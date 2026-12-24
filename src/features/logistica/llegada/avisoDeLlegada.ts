import { Platform } from 'react-native'
import * as Notifications from 'expo-notifications'
import { esEstadoHojaRuta } from '@/core/constants/estados'
import { logger } from '@/core/utils/logger'
import { useAuthStore } from '@/features/auth/store/auth.store'
import type { PosicionViaje } from '@/libs/api-client/types'
import { suscribirCola } from '../cola/colaConsola'
import { idDeItem, siguienteParada } from '../consola/hojaDeRuta'
import { marcarLlegada, paradasPendientes, rutaGuardada, type ParadaPendiente } from '../consola/llegadaDeParada'
import { useHojaRutaGuardada, type ActiveHojaRuta } from '../store/hojaRutaGuardada.store'
import { useParadasPospuestas } from '../store/paradasPospuestas.store'
import { seguirCercania } from './cercania'
import { avisoEnElTelefono, memoriaDe, olvidarAvisoEnElTelefono, recordar } from './memoriaDeAvisos'
import { useParadaPedida } from './paradaPedida.store'

/**
 * "¿Llegaste a…?" (S3): a local notice when the truck gets near the next stop, over Google Maps or with the screen off.
 * It never marks by itself: "¡Llegué!" stores the time of the tap and opens that stop; "Todavía no" only closes it.
 * Everything is read from the phone (saved trip, queue, memory), because the GPS task may run without any screen.
 */
const ID = 'llegada-a-parada'
/** Its own channel: the one of "Avisos" is of normal importance and Android does not let an app raise it later. */
export const CANAL_LLEGADA = 'llegada-a-parada'
const CATEGORIA = 'llegadaaparada'
export const ACCION_LLEGUE = 'llegue'
export const ACCION_TODAVIA_NO = 'todaviaNo'

interface DatosDelAviso {
  tipo: 'llegada-a-parada'
  aviso: string
  usuarioId: string
  hojaId: string
  paradaId: string
}

function leerDatos(datos: unknown): DatosDelAviso | null {
  const d = datos as Partial<DatosDelAviso> | null | undefined
  return d?.tipo === 'llegada-a-parada' && d.aviso && d.usuarioId && d.hojaId && d.paradaId ? (d as DatosDelAviso) : null
}

/** The open trip saved on the phone, only while it is in progress. */
function viajeEnCurso(hojaId?: string): ActiveHojaRuta | null {
  const { hoja } = useHojaRutaGuardada.getState()
  return hoja && (!hojaId || hoja.id === hojaId) && esEstadoHojaRuta(hoja.estado, 'EnCurso') ? hoja : null
}

interface Proxima extends ParadaPendiente {
  numero: number
  total: number
}

/** The next stop as the trip screen shows it, with its "Parada N de M", and every pending one. */
function situacion(usuarioId: string, hoja: ActiveHojaRuta): { pendientes: ParadaPendiente[]; proxima: Proxima | null } {
  const ruta = rutaGuardada(usuarioId, hoja)
  const pendientes = paradasPendientes(ruta)
  const item = siguienteParada(ruta.resumen, ruta.cobros)
  if (!item) return { pendientes, proxima: null }
  const id = 'cobro' in item ? item.cobro.id : idDeItem(item)
  const parada = pendientes.find((p) => p.id === id)
  if (!parada) return { pendientes, proxima: null }
  // Without shared numbering the collections go after the deliveries, as in their own list.
  const conNumero = item.numero === null
    ? { numero: ruta.resumen.total + ruta.cobros.findIndex((c) => c.id === id) + 1, total: ruta.resumen.total + ruta.cobros.length }
    : { numero: item.numero, total: ruta.resumen.totalParadas }
  return { pendientes, proxima: { ...parada, ...conNumero } }
}

async function cerrarEnElTelefono(): Promise<void> {
  try {
    await Notifications.dismissNotificationAsync(ID)
  } catch (e) {
    logger.warn('No se pudo cerrar el aviso de llegada', e)
  }
}

function retirarAviso(): void {
  if (!avisoEnElTelefono()) return
  olvidarAvisoEnElTelefono()
  void cerrarEnElTelefono()
}

/** The notice stays only while its stop is still the next one, not marked, on a trip in progress of this driver. */
function revisarAviso(): void {
  try {
    const avisada = avisoEnElTelefono()
    if (!avisada) return
    const usuarioId = useAuthStore.getState().user?.id
    const hoja = viajeEnCurso()
    const proxima = usuarioId && hoja ? situacion(usuarioId, hoja).proxima : null
    if (proxima?.visita !== avisada.visita || proxima.llegada) retirarAviso()
  } catch (e) {
    logger.error(e)
  }
}

/** Android leaves the notice up after a button. With only the JS running, nobody else would close it on "Todavía no". */
let escuchando = false
function escucharTodaviaNo(): void {
  if (escuchando) return
  Notifications.addNotificationResponseReceivedListener((respuesta) => {
    if (respuesta.actionIdentifier === ACCION_TODAVIA_NO) atenderAvisoDeLlegada(respuesta)
  })
  escuchando = true
}

async function mostrar(usuarioId: string, hojaId: string, proxima: Proxima, aviso: string): Promise<void> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CANAL_LLEGADA, {
        name: 'Llegada a una parada',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        // Same rule as the other notices (M9): a locked phone does not show the client or the address.
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      })
    }
    await Notifications.setNotificationCategoryAsync(CATEGORIA, [
      { identifier: ACCION_LLEGUE, buttonTitle: '¡Llegué!', options: { opensAppToForeground: true } },
      { identifier: ACCION_TODAVIA_NO, buttonTitle: 'Todavía no', options: { opensAppToForeground: false } },
    ])
    escucharTodaviaNo()
    const data: DatosDelAviso = { tipo: 'llegada-a-parada', aviso, usuarioId, hojaId, paradaId: proxima.id }
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: {
        title: `¿Llegaste a ${proxima.donde}?`,
        body: `${proxima.nombre} · Parada ${proxima.numero} de ${proxima.total}`,
        sound: 'default',
        categoryIdentifier: CATEGORIA,
        data: { ...data },
      },
      trigger: Platform.OS === 'android' ? { channelId: CANAL_LLEGADA } : null,
    })
    // Marked or resolved while it was being shown: nobody saw it on the phone yet to close it.
    if (!avisoEnElTelefono()) await cerrarEnElTelefono()
  } catch (e) {
    logger.warn('No se pudo mostrar el aviso de llegada', e)
    // Not shown is not asked: the next reading tries again.
    const memoria = memoriaDe(hojaId)
    if (memoria.avisada?.aviso !== aviso) return
    recordar(hojaId, { avisada: null, preguntadas: memoria.preguntadas.filter((v) => v !== proxima.visita) })
  }
}

/** Each batch of readings of the trip, with or without screens. Decides and stores before the first wait. */
export async function avisarSiLlego(usuarioId: string, hojaId: string, lecturas: readonly PosicionViaje[]): Promise<void> {
  const hoja = viajeEnCurso(hojaId)
  if (!hoja) return retirarAviso()
  const { pendientes, proxima } = situacion(usuarioId, hoja)
  const { preguntadas, preguntar } = seguirCercania({
    preguntadas: memoriaDe(hojaId).preguntadas,
    lecturas,
    pendientes,
    proxima: proxima && { visita: proxima.visita, marcada: proxima.llegada !== null },
  })
  recordar(hojaId, { preguntadas })
  if (proxima && preguntar) {
    const aviso = `${proxima.id}:${Date.now()}`
    recordar(hojaId, { avisada: { aviso, visita: proxima.visita } })
    return mostrar(usuarioId, hojaId, proxima, aviso)
  }
  revisarAviso()
  // He drove away without answering: the question is about a place where he no longer is.
  const avisada = avisoEnElTelefono()
  if (avisada && !preguntadas.includes(avisada.visita)) retirarAviso()
}

export const esAvisoDeLlegada = (respuesta: Notifications.NotificationResponse): boolean =>
  leerDatos(respuesta.notification.request.content.data) !== null

/**
 * A tap on the notice or on one of its buttons. `true`: go to the trip, which opens that stop (`useParadaPedida`).
 * Only "¡Llegué!" marks, at this moment. The same tap twice, or a notice of another driver, does nothing.
 */
export function atenderAvisoDeLlegada(respuesta: Notifications.NotificationResponse): boolean {
  const datos = leerDatos(respuesta.notification.request.content.data)
  if (!datos) return false
  const { aviso, usuarioId, hojaId, paradaId } = datos
  const avisada = avisoEnElTelefono()
  // An old tap must not close a newer notice.
  if (!avisada || avisada.aviso === aviso) {
    olvidarAvisoEnElTelefono()
    void cerrarEnElTelefono()
  }
  if (useAuthStore.getState().user?.id !== usuarioId || memoriaDe(hojaId).atendida === aviso) return false
  const hoja = viajeEnCurso(hojaId)
  if (hoja) recordar(hojaId, { atendida: aviso })
  if (respuesta.actionIdentifier === ACCION_TODAVIA_NO) return false
  if (hoja) {
    if (respuesta.actionIdentifier === ACCION_LLEGUE) marcarLlegada(usuarioId, hoja, paradaId)
    useParadaPedida.getState().pedir({ hojaId, paradaId })
  }
  return true
}

// Marked, resolved, postponed, trip closed or logout, from any screen: the pending notice goes away.
suscribirCola(revisarAviso)
useHojaRutaGuardada.subscribe(revisarAviso)
useParadasPospuestas.subscribe(revisarAviso)
useAuthStore.subscribe(revisarAviso)
