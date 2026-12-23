import * as Location from 'expo-location'
import { logger } from '@/core/utils/logger'
import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { aPosicion } from '@/features/logistica/gps/lecturas'
import { INTERVALO_TAREA_MS, precisionGps, registrarConsumidorGps, soltarTareaGps } from '@/features/logistica/gps/tareaCompartida'
import type { PosicionViaje } from '@/libs/api-client/types'
import { TOLERANCIA_RELOJ_MS } from '@/core/utils/fecha'
import { jornadasApi } from '../contrato'
import { TEXTOS } from '../textos'
import { colaPuntos } from './colaPuntos'
import { desdeLaConsulta, estaEnVivo, olvidarEnVivo } from './enVivo'
import { cambiarJornada, conInicioCorregido, leerJornada, type EstadoJornada, type JornadaLocal } from './estadoJornada'
import { cancelarRecordatorio } from './recordatorio'
import { anotarRespuesta, olvidarSinPermiso, sincronizarJornada } from './sincronizar'
import { useUiJornada } from './uiJornada'

/**
 * Registro de la jornada (S2): de las lecturas de la tarea compartida guarda una cada 5 minutos. Corre también con la
 * app cerrada, sin pantallas: todo sale del almacén. Nunca se escriben coordenadas en el log.
 */

/** Las lecturas llegan con unos segundos de más o de menos: sin margen, una de cada tantas esperaría un minuto más. */
const MARGEN = 0.9

interface Registro {
  usuarioId: string
  estado: EstadoJornada
  jornada: JornadaLocal
}

/** La jornada que hay que registrar ahora, de quien está en sesión; null si no hay, si se cerró sola o si va sin ubicación. */
function registroActivo(): Registro | null {
  const { isAuthenticated, user } = useAuthStore.getState()
  if (!isAuthenticated || !user?.id) return null
  const estado = leerJornada(user.id)
  return estado.jornada?.conUbicacion ? { usuarioId: user.id, estado, jornada: estado.jornada } : null
}

export const seRegistraLaJornada = () => registroActivo() !== null

const intervaloDe = ({ jornada, estado: { ajustes } }: Registro) =>
  (estaEnVivo(jornada.id) ? ajustes.segundosEntrePuntosEnVivo : ajustes.segundosEntrePuntos) * 1000 * MARGEN

/** Una hora guardada que todavía no llegó se anotó con el reloj adelantado. */
const esFutura = (ms: number) => ms > Date.now() + TOLERANCIA_RELOJ_MS

const CLAVE_SESION = 'jornada-sesion-desde'

/**
 * Desde cuándo está en sesión esta persona en este teléfono, en ms. Android puede entregar primero una lectura guardada
 * de antes, tomada durante la sesión de otra persona. Sin dato (entró con una versión anterior) no se descarta nada.
 */
function enSesionDesde(usuarioId: string): number {
  try {
    const sesion = JSON.parse(storage.getString(CLAVE_SESION) ?? 'null') as { usuarioId: string; desde: number } | null
    return sesion?.usuarioId === usuarioId ? sesion.desde : 0
  } catch {
    return 0
  }
}

function anotarSesion(usuarioId: string): void {
  try {
    storage.set(CLAVE_SESION, JSON.stringify({ usuarioId, desde: Date.now() }))
  } catch (e) {
    logger.warn('No se pudo anotar desde cuándo está la sesión', e)
  }
}

/** Encola las lecturas que tocan, con su hora original. Devuelve si guardó alguna. */
function guardar(registro: Registro, lecturas: Location.LocationObject[]): boolean {
  const { usuarioId, estado } = registro
  let { jornada } = registro
  const sinConfirmar = estado.pendientes.some((p) => p.tipo === 'iniciar' && p.id === jornada.id)
  if (sinConfirmar && esFutura(Date.parse(jornada.iniciadaEn))) {
    // Solo una lectura de ahora sirve para corregir el inicio: una guardada de antes lo llevaría a horas o días atrás.
    const ahora = Date.now()
    const sesion = enSesionDesde(usuarioId)
    const deAhora = lecturas.map((l) => l.timestamp)
      .filter((t) => Math.abs(ahora - t) <= TOLERANCIA_RELOJ_MS && (esFutura(sesion) || t >= sesion))
    if (deAhora.length === 0) return false
    const inicio = Math.min(ahora, Math.max(...deAhora))
    jornada = cambiarJornada(usuarioId, conInicioCorregido(jornada.id, inicio)).jornada ?? jornada
  }
  // Una marca futura no descarta nada: si no, no se guardaría ningún punto hasta que el reloj la alcance.
  const desde = Math.max(...[Date.parse(jornada.iniciadaEn), enSesionDesde(usuarioId)].filter((m) => !esFutura(m)), 0)
  const hasta = Date.parse(jornada.cierreAutomaticoEl)
  let ultimo = estado.ultimoPunto !== null && esFutura(estado.ultimoPunto) ? null : estado.ultimoPunto
  const puntos: PosicionViaje[] = []
  for (const lectura of [...lecturas].sort((a, b) => a.timestamp - b.timestamp)) {
    const en = lectura.timestamp
    // Android puede entregar primero una lectura vieja, de antes de empezar o de entrar: no es de esta jornada.
    if (en < desde || en >= hasta || (ultimo !== null && en - ultimo < intervaloDe(registro))) continue
    const posicion = aPosicion(lectura)
    if (!posicion) continue
    puntos.push(posicion)
    ultimo = en
  }
  if (puntos.length === 0) return false
  colaPuntos.encolar(usuarioId, puntos.map((p) => ({ ...p, jornadaId: jornada.id })))
  cambiarJornada(usuarioId, (e) => ({ ...e, ultimoPunto: ultimo }))
  return true
}

/** Una ráfaga en curso. Con la pantalla apagada ningún reloj de JS corre: lo que espera termina recién al cortarla. */
interface Rafaga {
  cortada: boolean
  /** Se cumple al cortarla. */
  corte: Promise<void>
  cortar: () => void
}

let enCurso: Rafaga | null = null

function empezarRafaga(): Rafaga {
  let soltar = () => {}
  const rafaga: Rafaga = {
    cortada: false,
    corte: new Promise<void>((listo) => { soltar = listo }),
    cortar: () => { rafaga.cortada = true; soltar() },
  }
  return rafaga
}

/** Termina la ráfaga en curso, esté esperando lo que esté: no guarda nada más y ya puede empezar otra. */
function cortarRafaga(): void {
  enCurso?.cortar()
  enCurso = null
}

/** Espera `ms`, o hasta que se corte la ráfaga. */
async function espera(ms: number, { corte }: Rafaga): Promise<void> {
  let reloj: ReturnType<typeof setTimeout> | undefined
  await Promise.race([new Promise<void>((listo) => { reloj = setTimeout(listo, ms) }), corte])
  clearTimeout(reloj)
}

async function lecturaDeAhora(limiteMs: number, rafaga: Rafaga): Promise<Location.LocationObject | null> {
  try {
    return await Promise.race([
      // Sin diálogos: esto corre con la app en segundo plano.
      precisionGps().then((accuracy) => Location.getCurrentPositionAsync({ accuracy, mayShowUserSettingsDialog: false })),
      espera(limiteMs, rafaga).then(() => null),
    ])
  } catch {
    return null
  }
}

/**
 * Lecturas más seguidas hasta la próxima de la tarea. Se piden desde acá, sin rearmar la tarea: en segundo plano Android
 * no lo permite, y además no cambia nada de lo que se ve en el teléfono. Con la pantalla apagada no hay relojes que las
 * pidan: la próxima lectura de la tarea la corta, y mientras tanto se guarda una por cada lectura de la tarea.
 */
async function rafaga(jornadaId: string): Promise<void> {
  if (enCurso) return
  const esta = empezarRafaga()
  enCurso = esta
  try {
    const empezo = Date.now()
    for (let n = 1; ; n++) {
      const antes = registroActivo()
      if (antes?.jornada.id !== jornadaId || !estaEnVivo(jornadaId)) return
      const paso = antes.estado.ajustes.segundosEntrePuntosEnVivo * 1000
      const turno = empezo + n * paso
      if (turno > empezo + INTERVALO_TAREA_MS - paso / 2) return
      await espera(Math.max(0, turno - Date.now()), esta)
      if (esta.cortada) return
      const registro = registroActivo()
      if (registro?.jornada.id !== jornadaId || !estaEnVivo(jornadaId)) return
      const lectura = await lecturaDeAhora(paso, esta)
      if (esta.cortada) return
      const ahora = registroActivo()
      if (lectura && ahora?.jornada.id === jornadaId && guardar(ahora, [lectura])) await sincronizarJornada(ahora.usuarioId)
      if (esta.cortada) return
    }
  } finally {
    if (enCurso === esta) enCurso = null
  }
}

async function consultar({ usuarioId, jornada, estado }: Registro): Promise<void> {
  // El servidor todavía no conoce esta jornada: primero sale lo que espera.
  if (estado.pendientes.length > 0) {
    await sincronizarJornada(usuarioId)
    return
  }
  try {
    const r = await jornadasApi.enVivo(jornada.id)
    if (registroActivo()?.jornada.id === jornada.id && !anotarRespuesta(usuarioId, jornada.id, r)) await soltarTareaGps()
  } catch {
    // Sin señal o sin respuesta: se vuelve a preguntar en la próxima lectura.
  }
}

async function alRecibir(lecturas: Location.LocationObject[]): Promise<void> {
  cortarRafaga()
  const registro = registroActivo()
  if (!registro) return
  if (guardar(registro, lecturas)) {
    useUiJornada.getState().anotarFallaGps(false)
    await sincronizarJornada(registro.usuarioId)
  }
  const ahora = registroActivo()
  if (!ahora) {
    await soltarTareaGps()
    return
  }
  if (desdeLaConsulta(ahora.jornada.id) >= ahora.estado.ajustes.segundosEntreConsultasEnVivo * 1000 * MARGEN) await consultar(ahora)
  await rafaga(ahora.jornada.id)
}

registrarConsumidorGps({ nombre: 'jornada', aviso: TEXTOS.avisoGps, activo: seRegistraLaJornada, alRecibir })

// Cerrar sesión corta el registro y el recordatorio. Lo que no salió queda en la cola de esa persona, para cuando vuelva.
useAuthStore.subscribe((estado, antes) => {
  const salio = antes.isAuthenticated && !estado.isAuthenticated
  if (!salio && antes.user?.id === estado.user?.id) return
  const usuarioId = estado.user?.id
  if (usuarioId && usuarioId !== antes.user?.id) anotarSesion(usuarioId)
  cortarRafaga()
  olvidarEnVivo()
  olvidarSinPermiso()
  useUiJornada.getState().limpiar()
  if (!salio && !antes.user) return
  void soltarTareaGps()
  void cancelarRecordatorio()
})
