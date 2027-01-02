import { registrarColaEnDisco } from '@/core/offline/colasEnDisco'
import { formatToLocalTime } from '@/core/utils/fecha'
import { storage } from '@/core/utils/storage'
import type { JornadaActual, JornadaPropia, ResumenJornada } from '../contrato'
import { cierreAutomaticoDe } from './horario'

/**
 * La jornada del vendedor en el teléfono: una entrada por usuario en el MMKV cifrado. Es lo que manda sin señal: lo
 * último que dijo el servidor más lo que se hizo acá y todavía no salió (`pendientes`, en orden).
 */
export interface JornadaLocal {
  id: string
  iniciadaEn: string
  cierreAutomaticoEl: string
  conUbicacion: boolean
}

export interface CierreLocal {
  id: string
  iniciadaEn: string
  cerradaEn: string
  /** null hasta que el servidor conteste: sin señal los totales no se conocen. */
  resumen: ResumenJornada | null
}

export type Operacion =
  | { tipo: 'iniciar'; id: string; iniciadaEn: string; conUbicacion: boolean }
  | { tipo: 'ubicacion'; id: string; conUbicacion: boolean }
  | { tipo: 'cerrar'; id: string; cerradaEn: string }
  | { tipo: 'visto'; id: string }

export type AjustesJornada = Pick<
  JornadaActual, 'horaRecordatorio' | 'segundosEntrePuntos' | 'segundosEntreConsultasEnVivo' | 'segundosEntrePuntosEnVivo'
>

export interface EstadoJornada {
  /** Lo decide el servidor. Sin haberlo leído nunca es false: nadie queda sin trabajar por falta de señal. */
  requiere: boolean
  ajustes: AjustesJornada
  jornada: JornadaLocal | null
  cierre: CierreLocal | null
  avisoCierre: { jornadaId: string; hora: string } | null
  pendientes: Operacion[]
  /** Hora de la última lectura guardada, en ms. */
  ultimoPunto: number | null
  /** El último cierre automático que ya leyó: una respuesta vieja del servidor no lo vuelve a mostrar. */
  ultimoVisto: string | null
}

const AJUSTES: AjustesJornada = {
  horaRecordatorio: '20:30', segundosEntrePuntos: 300, segundosEntreConsultasEnVivo: 60, segundosEntrePuntosEnVivo: 15,
}

const VACIO: EstadoJornada = {
  requiere: false, ajustes: AJUSTES, jornada: null, cierre: null, avisoCierre: null, pendientes: [], ultimoPunto: null, ultimoVisto: null,
}

const claveDe = (usuarioId: string) => `jornada:${usuarioId}`
const oyentes = new Set<() => void>()

export const textoDeJornada = (usuarioId: string | undefined): string | undefined =>
  usuarioId ? storage.getString(claveDe(usuarioId)) : undefined

export function suscribirJornada(oyente: () => void): () => void {
  oyentes.add(oyente)
  return () => { oyentes.delete(oyente) }
}

/** Pasada la hora del cierre automático la jornada ya no está abierta, con o sin señal (S3). */
function conCierreAutomatico(e: EstadoJornada, ahora: number): EstadoJornada {
  const j = e.jornada
  if (!j || ahora < Date.parse(j.cierreAutomaticoEl)) return e
  // Con la hora del teléfono adelantada el servidor la sigue dando por abierta: el aviso que ya leyó no vuelve.
  if (j.id === e.ultimoVisto) return { ...e, jornada: null }
  return { ...e, jornada: null, avisoCierre: { jornadaId: j.id, hora: formatToLocalTime(j.cierreAutomaticoEl, 'HH:mm') } }
}

export function leerJornada(usuarioId: string | undefined, ahora = Date.now()): EstadoJornada {
  try {
    const guardado = JSON.parse(textoDeJornada(usuarioId) ?? 'null') as Partial<EstadoJornada> | null
    if (!guardado) return VACIO
    const pendientes = Array.isArray(guardado.pendientes) ? guardado.pendientes : []
    return conCierreAutomatico({ ...VACIO, ...guardado, ajustes: { ...AJUSTES, ...guardado.ajustes }, pendientes }, ahora)
  } catch {
    return VACIO
  }
}

export function cambiarJornada(usuarioId: string, cambio: (e: EstadoJornada) => EstadoJornada, ahora = Date.now()): EstadoJornada {
  const nuevo = cambio(leerJornada(usuarioId, ahora))
  const texto = JSON.stringify(nuevo)
  if (texto !== textoDeJornada(usuarioId)) {
    storage.set(claveDe(usuarioId), texto)
    oyentes.forEach((o) => o())
  }
  return nuevo
}

const aLocal = ({ id, iniciadaEn, cierreAutomaticoEl, conUbicacion }: JornadaPropia): JornadaLocal =>
  ({ id, iniciadaEn, cierreAutomaticoEl, conUbicacion })

const segundos = (v: unknown, porDefecto: number) => (typeof v === 'number' && v > 0 ? v : porDefecto)

/**
 * El inicio que el servidor todavía no conoce se anotó con el reloj adelantado y así no lo va a aceptar, ni los puntos
 * anteriores a él: pasa a `inicio`, con su cierre automático. Uno ya confirmado no se toca.
 */
export const conInicioCorregido = (id: string, inicio: number) => (e: EstadoJornada): EstadoJornada => {
  const esInicio = (p: Operacion) => p.tipo === 'iniciar' && p.id === id
  if (e.jornada?.id !== id || !e.pendientes.some(esInicio)) return e
  const iniciadaEn = new Date(inicio).toISOString()
  return {
    ...e,
    jornada: { ...e.jornada, iniciadaEn, cierreAutomaticoEl: new Date(cierreAutomaticoDe(inicio)).toISOString() },
    pendientes: e.pendientes.map((p) => (esInicio(p) ? { ...p, iniciadaEn } : p)),
  }
}

/** Lo que dijo `GET /actual`. Se aplica solo sin nada pendiente: si no, lo hecho en el teléfono es más nuevo. */
export const conLoDelServidor = (r: JornadaActual) => (e: EstadoJornada): EstadoJornada => {
  const abierta = r.jornada && !r.jornada.cerradaEn ? aLocal(r.jornada) : null
  const aviso = r.cierreAutomaticoPendiente
  return {
    ...e,
    requiere: r.requiereJornada === true,
    ajustes: {
      horaRecordatorio: r.horaRecordatorio || AJUSTES.horaRecordatorio,
      segundosEntrePuntos: segundos(r.segundosEntrePuntos, AJUSTES.segundosEntrePuntos),
      segundosEntreConsultasEnVivo: segundos(r.segundosEntreConsultasEnVivo, AJUSTES.segundosEntreConsultasEnVivo),
      segundosEntrePuntosEnVivo: segundos(r.segundosEntrePuntosEnVivo, AJUSTES.segundosEntrePuntosEnVivo),
    },
    jornada: abierta,
    ultimoPunto: abierta && abierta.id === e.jornada?.id ? e.ultimoPunto : null,
    avisoCierre: aviso && aviso.jornadaId !== e.ultimoVisto ? { jornadaId: aviso.jornadaId, hora: aviso.hora.slice(0, 5) } : null,
  }
}

/** El servidor dice que esta persona no usa jornada. */
export const sinJornada = (e: EstadoJornada): EstadoJornada => ({ ...e, requiere: false, jornada: null, avisoCierre: null })

const mismoId = <T extends { id: string }>(v: T | null, de: string, a: string): T | null => (v?.id === de ? { ...v, id: a } : v)

/**
 * Contestó el inicio. Si ya había otra abierta (`r.id` distinto), el teléfono sigue con ella: su id reemplaza al propio
 * en todo lo que espera, y lo que quede distinto (la ubicación) se vuelve a mandar.
 */
export const conInicioConfirmado = (op: Extract<Operacion, { tipo: 'iniciar' }>, r: JornadaPropia) => (e: EstadoJornada): EstadoJornada => {
  const resto = e.pendientes.filter((p) => !(p.tipo === 'iniciar' && p.id === op.id)).map((p) => (p.id === op.id ? { ...p, id: r.id } : p))
  const base = {
    ...e,
    pendientes: resto,
    cierre: mismoId(e.cierre, op.id, r.id),
    avisoCierre: e.avisoCierre?.jornadaId === op.id ? { ...e.avisoCierre, jornadaId: r.id } : e.avisoCierre,
    ultimoVisto: e.ultimoVisto === op.id ? r.id : e.ultimoVisto,
  }
  if (e.jornada?.id !== op.id) return base
  if (r.cerradaEn) {
    const aviso = r.cerradaSola && r.id !== e.ultimoVisto
      ? { jornadaId: r.id, hora: formatToLocalTime(r.cerradaEn, 'HH:mm') }
      : e.avisoCierre
    return { ...base, jornada: null, avisoCierre: aviso }
  }
  const { conUbicacion } = e.jornada
  const falta = r.conUbicacion !== conUbicacion && !resto.some((p) => p.tipo === 'ubicacion' && p.id === r.id)
  return {
    ...base,
    jornada: { ...aLocal(r), conUbicacion },
    pendientes: falta ? [...resto, { tipo: 'ubicacion', id: r.id, conUbicacion }] : resto,
  }
}

/** Lo hecho sin señal sale solo al volver. El "visto" no se cuenta: no es algo que la persona haya cargado. */
registrarColaEnDisco({
  nombre: 'jornada',
  suscribir: suscribirJornada,
  contar: (usuarioId) => ({ salenSolas: leerJornada(usuarioId).pendientes.filter((o) => o.tipo !== 'visto').length, paraRevisar: 0 }),
})
