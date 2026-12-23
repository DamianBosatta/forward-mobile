import { Linking } from 'react-native'
import { randomUUID } from 'expo-crypto'
import * as Location from 'expo-location'
import { diaArgentina } from '@/core/utils/fecha'
import { logger } from '@/core/utils/logger'
import { pedirEncenderUbicacion, pedirPermisoDeAvisos, ubicacionApagada } from '@/features/logistica/gps/permisosGps'
import { armarTareaGps, soltarTareaGps, tareaArrancadaEnEsteProceso } from '@/features/logistica/gps/tareaCompartida'
import { cambiarJornada, leerJornada, type EstadoJornada, type Operacion } from './estadoJornada'
import { cierreAutomaticoDe } from './horario'
import { seRegistraLaJornada } from './registroJornada'
import { sincronizarJornada } from './sincronizar'
import { useUiJornada } from './uiJornada'

/** Sin una lectura en tres intervalos, la ubicación no se está guardando aunque la tarea figure andando. */
const INTERVALOS_SIN_LECTURA = 3

let armadaEn = 0
/** Una tarea arrancada con la ubicación del teléfono apagada no se recupera sola al prenderla: hay que rearmarla. */
let sinProveedor = false

/** Arranca, rearma o suelta la tarea según la jornada, y anota si la ubicación se está pudiendo guardar. Nunca falla. */
async function ajustarRegistro(usuarioId: string): Promise<void> {
  const { anotarFallaGps } = useUiJornada.getState()
  if (!seRegistraLaJornada()) {
    anotarFallaGps(false)
    await soltarTareaGps()
    return
  }
  if (await ubicacionApagada()) {
    sinProveedor = true
    anotarFallaGps(true)
    return
  }
  try {
    const reiniciar = sinProveedor || !tareaArrancadaEnEsteProceso()
    const rearmada = await armarTareaGps({ reiniciar })
    if (rearmada || armadaEn === 0) armadaEn = Date.now()
    sinProveedor = false
  } catch (e) {
    logger.warn('No se pudo arrancar el GPS de la jornada', e)
    anotarFallaGps(true)
    return
  }
  const { jornada, ultimoPunto, ajustes } = leerJornada(usuarioId)
  const desde = Math.max(ultimoPunto ?? 0, armadaEn, jornada ? Date.parse(jornada.iniciadaEn) : 0)
  anotarFallaGps(Date.now() - desde > INTERVALOS_SIN_LECTURA * ajustes.segundosEntrePuntos * 1000)
}

const conUbicacion = (valor: boolean) => (e: EstadoJornada): EstadoJornada => {
  const j = e.jornada
  if (!j || j.conUbicacion === valor) return e
  const esInicio = (p: Operacion) => p.tipo === 'iniciar' && p.id === j.id
  const pendientes = e.pendientes.some(esInicio)
    ? e.pendientes.map((p) => (esInicio(p) ? { ...p, conUbicacion: valor } : p))
    : [...e.pendientes.filter((p) => !(p.tipo === 'ubicacion' && p.id === j.id)), { tipo: 'ubicacion' as const, id: j.id, conUbicacion: valor }]
  return { ...e, jornada: { ...j, conUbicacion: valor }, pendientes }
}

/** Compara la jornada con el permiso real del teléfono (se puede sacar desde los ajustes) y deja la tarea como corresponde. */
export async function revisarRegistro(usuarioId: string): Promise<void> {
  if (leerJornada(usuarioId).jornada) {
    try {
      const { granted } = await Location.getForegroundPermissionsAsync()
      cambiarJornada(usuarioId, conUbicacion(granted))
    } catch (e) {
      logger.warn('No se pudo leer el permiso de ubicación', e)
    }
  }
  await ajustarRegistro(usuarioId)
}

let iniciando: Promise<void> | null = null

/** Abre la jornada en el teléfono, con o sin señal y con o sin permiso de ubicación (S1). Dos toques abren una sola. */
export function iniciarJornada(usuarioId: string): Promise<void> {
  iniciando ??= iniciar(usuarioId).finally(() => { iniciando = null })
  return iniciando
}

async function iniciar(usuarioId: string): Promise<void> {
  const ahora = Date.now()
  let granted = false
  try {
    granted = (await Location.requestForegroundPermissionsAsync()).granted
  } catch (e) {
    logger.warn('No se pudo pedir el permiso de ubicación', e)
  }
  await pedirPermisoDeAvisos()
  cambiarJornada(usuarioId, (e) => {
    // Mientras se contestaban los permisos el servidor pudo avisar que ya había una abierta.
    if (e.jornada) return e
    const id = randomUUID()
    const iniciadaEn = new Date(ahora).toISOString()
    return {
      ...e,
      jornada: { id, iniciadaEn, cierreAutomaticoEl: new Date(cierreAutomaticoDe(ahora)).toISOString(), conUbicacion: granted },
      cierre: null,
      ultimoPunto: null,
      pendientes: [...e.pendientes, { tipo: 'iniciar', id, iniciadaEn, conUbicacion: granted }],
    }
  })
  await ajustarRegistro(usuarioId)
}

/** Cierra la jornada en el teléfono y muestra el resumen; los totales llegan cuando contesta el servidor. */
export async function cerrarJornada(usuarioId: string): Promise<void> {
  cambiarJornada(usuarioId, (e) => {
    if (!e.jornada) return e
    const { id, iniciadaEn } = e.jornada
    const cerradaEn = new Date().toISOString()
    return {
      ...e,
      jornada: null,
      cierre: { id, iniciadaEn, cerradaEn, resumen: null },
      pendientes: [...e.pendientes, { tipo: 'cerrar', id, cerradaEn }],
    }
  })
  await ajustarRegistro(usuarioId)
}

/** Leyó el resumen. Si es de hoy ya terminó por hoy: no se le vuelve a ofrecer iniciar en pantalla completa. */
export function descartarResumen(usuarioId: string): void {
  const { cierre } = leerJornada(usuarioId)
  cambiarJornada(usuarioId, (e) => ({ ...e, cierre: null }))
  if (cierre && diaArgentina(Date.parse(cierre.cerradaEn)) === diaArgentina(Date.now())) useUiJornada.getState().soloConsultar()
}

export function marcarCierreVisto(usuarioId: string): void {
  cambiarJornada(usuarioId, (e) => {
    if (!e.avisoCierre) return e
    const { jornadaId } = e.avisoCierre
    return { ...e, avisoCierre: null, ultimoVisto: jornadaId, pendientes: [...e.pendientes, { tipo: 'visto', id: jornadaId }] }
  })
}

/** "Activar ubicación": si el sistema ya no deja preguntar, abre los ajustes de la app. */
export async function activarUbicacion(usuarioId: string): Promise<void> {
  try {
    const permiso = await Location.requestForegroundPermissionsAsync()
    if (!permiso.granted && !permiso.canAskAgain) await Linking.openSettings()
  } catch (e) {
    logger.warn('No se pudo pedir el permiso de ubicación', e)
  }
  await revisarRegistro(usuarioId)
}

/** "Revisar ubicación": ofrece prenderla y vuelve a mirar. */
export async function revisarUbicacion(usuarioId: string): Promise<void> {
  await pedirEncenderUbicacion()
  await revisarRegistro(usuarioId)
}

/** Trae el estado del servidor y manda lo que espera. */
export const refrescarJornada = (usuarioId: string) => sincronizarJornada(usuarioId, { leerDelServidor: true })
