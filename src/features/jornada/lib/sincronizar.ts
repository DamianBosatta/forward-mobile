import { useAuthStore } from '@/core/auth/store/auth.store'
import { MAX_PUNTOS_POR_LOTE, jornadasApi, type EstadoEnVivo } from '../contrato'
import { colaPuntos, type PuntoEnCola } from './colaPuntos'
import { anotarEnVivo } from './enVivo'
import {
  cambiarJornada, conInicioConfirmado, conLoDelServidor, leerJornada, sinJornada, textoDeJornada, type Operacion,
} from './estadoJornada'
import { puedeTenerJornada } from './puedeTenerJornada'

/** `sinSenal`: algo sigue esperando y hay que reintentar. */
export type ResultadoSincronizar = 'alDia' | 'sinSenal'

const DIA_MS = 24 * 60 * 60_000
/** Vueltas a `GET /actual` si el estado del teléfono cambia mientras contesta. */
const MAX_LECTURAS = 3

/** Usuarios a los que el servidor contestó 403: no usan jornada. No se vuelve a preguntar hasta reabrir la app o entrar de nuevo. */
const sinPermiso = new Set<string>()
export const olvidarSinPermiso = () => sinPermiso.clear()

const statusDe = (e: unknown): number | null => {
  const s = (e as { status?: unknown } | null)?.status
  return typeof s === 'number' ? s : null
}
/** El servidor lo rechazó y repetirlo igual no cambia nada. Sin red, 5xx, sesión vencida o demasiados pedidos: se repite. */
const esRechazo = (status: number | null): status is number =>
  status !== null && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429

/** `api` manda el token de quien está en sesión: lo de otra persona no se manda. */
const esMiSesion = (usuarioId: string) => {
  const { isAuthenticated, user } = useAuthStore.getState()
  return isAuthenticated && user?.id === usuarioId
}

const sinPuntoId = ({ jornadaId: _id, ...posicion }: PuntoEnCola) => posicion

/** El servidor dice que esa jornada ya no está abierta: el teléfono deja de registrar y pregunta cómo quedó. */
function cerradaPorElServidor(usuarioId: string, id: string): void {
  if (leerJornada(usuarioId).jornada?.id !== id) return
  void sincronizarJornada(usuarioId, { leerDelServidor: true })
  cambiarJornada(usuarioId, (e) => (e.jornada?.id === id ? { ...e, jornada: null } : e))
}

/** Anota lo que el servidor contestó sobre la jornada. Devuelve si sigue abierta. */
export function anotarRespuesta(usuarioId: string, id: string, r: EstadoEnVivo | null | undefined): boolean {
  anotarEnVivo(id, { enVivoHasta: r?.enVivoHasta ?? null })
  if (r?.jornadaAbierta !== false) return true
  cerradaPorElServidor(usuarioId, id)
  return false
}

const quitarOperacion = (usuarioId: string, op: Operacion) => {
  const clave = JSON.stringify(op)
  cambiarJornada(usuarioId, (e) => {
    const i = e.pendientes.findIndex((p) => JSON.stringify(p) === clave)
    return i < 0 ? e : { ...e, pendientes: e.pendientes.filter((_, j) => j !== i) }
  })
}

/** El servidor nunca va a aceptar ese inicio: se olvida la jornada entera, con sus puntos. */
function abandonar(usuarioId: string, id: string): void {
  colaPuntos.descartar(usuarioId, id)
  cambiarJornada(usuarioId, (e) => ({
    ...e,
    jornada: e.jornada?.id === id ? null : e.jornada,
    pendientes: e.pendientes.filter((p) => p.id !== id),
  }))
}

async function mandarOperacion(usuarioId: string, op: Operacion): Promise<ResultadoSincronizar> {
  try {
    if (op.tipo === 'iniciar') {
      const { id, iniciadaEn, conUbicacion } = op
      const r = await jornadasApi.iniciar({ id, iniciadaEn, conUbicacion })
      // Primero los puntos: si la app se cierra en el medio, el inicio se repite y el servidor contesta lo mismo.
      if (r.id !== id) colaPuntos.pasarA(usuarioId, id, r.id)
      cambiarJornada(usuarioId, conInicioConfirmado(op, r))
      return 'alDia'
    }
    if (op.tipo === 'ubicacion') await jornadasApi.ubicacion(op.id, op.conUbicacion)
    else if (op.tipo === 'visto') await jornadasApi.cierreVisto(op.id)
    else {
      const { resumen } = await jornadasApi.cerrar(op.id, op.cerradaEn)
      cambiarJornada(usuarioId, (e) => (e.cierre?.id === op.id ? { ...e, cierre: { ...e.cierre, resumen } } : e))
    }
  } catch (e) {
    const status = statusDe(e)
    if (!esRechazo(status)) return 'sinSenal'
    if (op.tipo === 'iniciar') {
      // Un teléfono con la hora adelantada da 400 hasta que llega esa hora: se insiste mientras el contrato lo acepte.
      if (status !== 403 && Date.now() - Date.parse(op.iniciadaEn) < DIA_MS) return 'sinSenal'
      abandonar(usuarioId, op.id)
      return 'alDia'
    }
    if (op.tipo === 'cerrar' && status === 400 && Date.now() - Date.parse(op.cerradaEn) < DIA_MS) return 'sinSenal'
  }
  quitarOperacion(usuarioId, op)
  return 'alDia'
}

/** Manda los puntos que esperan (los de `soloId`, si viene), de lo más viejo a lo más nuevo. */
async function mandarPuntos(usuarioId: string, soloId?: string): Promise<ResultadoSincronizar> {
  for (;;) {
    if (!esMiSesion(usuarioId)) return 'sinSenal'
    const puntos = colaPuntos.leer(usuarioId).filter((p) => !soloId || p.jornadaId === soloId)
    if (puntos.length === 0) return 'alDia'
    const { jornadaId } = puntos[0]
    const lote = puntos.filter((p) => p.jornadaId === jornadaId).slice(0, MAX_PUNTOS_POR_LOTE)
    try {
      const r = await jornadasApi.posiciones(jornadaId, lote.map(sinPuntoId))
      colaPuntos.quitar(usuarioId, lote)
      if (leerJornada(usuarioId).jornada?.id === jornadaId) anotarRespuesta(usuarioId, jornadaId, r)
    } catch (e) {
      const status = statusDe(e)
      if (!esRechazo(status)) return 'sinSenal'
      // 400: el lote está mal y repetirlo trabaría lo que viene atrás. El resto: esa jornada no admite puntos.
      if (status === 400) colaPuntos.quitar(usuarioId, lote)
      else colaPuntos.descartar(usuarioId, jornadaId)
    }
  }
}

/** Lo que espera, en orden: cada inicio antes que sus puntos, y los puntos antes que el cierre. */
async function mandarPendientes(usuarioId: string): Promise<ResultadoSincronizar> {
  for (;;) {
    if (!esMiSesion(usuarioId)) return 'sinSenal'
    const op = leerJornada(usuarioId).pendientes[0]
    if (!op) return mandarPuntos(usuarioId)
    if (op.tipo === 'cerrar' && (await mandarPuntos(usuarioId, op.id)) === 'sinSenal') return 'sinSenal'
    if (!esMiSesion(usuarioId) || (await mandarOperacion(usuarioId, op)) === 'sinSenal') return 'sinSenal'
  }
}

async function ronda(usuarioId: string, leerDelServidor: boolean): Promise<ResultadoSincronizar> {
  for (let i = 0; i < MAX_LECTURAS; i++) {
    if ((await mandarPendientes(usuarioId)) === 'sinSenal') return 'sinSenal'
    if (!leerDelServidor || sinPermiso.has(usuarioId)) return 'alDia'
    if (esMiSesion(usuarioId) && !puedeTenerJornada(useAuthStore.getState().user?.permissions)) {
      // El servidor contestaría 403: no se le pregunta y queda igual que si lo hubiera hecho.
      cambiarJornada(usuarioId, sinJornada)
      return 'alDia'
    }
    const antes = textoDeJornada(usuarioId)
    try {
      const r = await jornadasApi.actual()
      if (!esMiSesion(usuarioId)) return 'sinSenal'
      if (!r) return 'alDia'
      if (textoDeJornada(usuarioId) !== antes) continue
      cambiarJornada(usuarioId, conLoDelServidor(r))
      return 'alDia'
    } catch (e) {
      const status = statusDe(e)
      if (status === 403 && esMiSesion(usuarioId)) {
        sinPermiso.add(usuarioId)
        cambiarJornada(usuarioId, sinJornada)
      }
      // Un servidor sin esta función (404) o sin señal: vale lo último que se supo.
      return esRechazo(status) ? 'alDia' : 'sinSenal'
    }
  }
  return 'alDia'
}

let fila: Promise<unknown> = Promise.resolve()
let enEspera: { usuarioId: string; leerDelServidor: boolean; promesa: Promise<ResultadoSincronizar> } | null = null

/**
 * Manda lo que espera y, con `leerDelServidor`, trae el estado actual. Una ronda por vez: nada sale dos veces en
 * paralelo. Los pedidos que llegan durante una ronda comparten la siguiente. Nunca falla.
 */
export function sincronizarJornada(usuarioId: string, { leerDelServidor = false } = {}): Promise<ResultadoSincronizar> {
  if (enEspera?.usuarioId === usuarioId) {
    enEspera.leerDelServidor ||= leerDelServidor
    return enEspera.promesa
  }
  const pedido = { usuarioId, leerDelServidor, promesa: undefined as unknown as Promise<ResultadoSincronizar> }
  pedido.promesa = fila.then(() => {
    if (enEspera === pedido) enEspera = null
    return ronda(usuarioId, pedido.leerDelServidor)
  })
  enEspera = pedido
  fila = pedido.promesa.catch(() => {})
  return pedido.promesa
}
