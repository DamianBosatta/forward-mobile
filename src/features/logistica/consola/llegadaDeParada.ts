import type { ParadaDto } from '@/libs/api-client/types'
import { logger } from '@/core/utils/logger'
import { paradasCobroDe, type ParadaCobro } from '@/features/cobros/paradaCobro'
import { leerCola, type AccionEnCola } from '../cola/colaConsola'
import { conAccionesCobroEnCola, conAccionesEnCola } from '../cola/conAccionesEnCola'
import { encolarDeshacerLlegada, encolarLlegada } from '../cola/encolarLlegada'
import { llegadaEnPantalla } from '../cola/llegadas'
import { noPreguntarEnEsteAcercamiento } from '../llegada/memoriaDeAvisos'
import type { ActiveHojaRuta } from '../store/hojaRutaGuardada.store'
import { useParadasPospuestas } from '../store/paradasPospuestas.store'
import { claveDeVisita } from './agruparParadas'
import {
  SIN_ORDEN_LOCAL, dondeDeItem, paradaHecha, puntoDeItem, resumenRuta,
  type OrdenLocal, type ParadaDeCualquierTipo, type PuntoDelMapa, type ResumenRuta,
} from './hojaDeRuta'
import { paradasProveedorDe, type ParadaProveedor } from './paradaProveedor'

/** The trip as the driver sees it: what the server sent plus what this phone has not sent yet (reports, arrivals, order). */
export interface RutaEnElTelefono {
  detalles: ParadaDto[]
  cobros: ParadaCobro[]
  proveedores: ParadaProveedor[]
  resumen: ResumenRuta
}

/** `cola`: the actions of this trip. The one place that builds the route, for the console and for the notice with the screen off. */
export function rutaEnElTelefono(hoja: ActiveHojaRuta, cola: AccionEnCola[], orden: OrdenLocal = SIN_ORDEN_LOCAL): RutaEnElTelefono {
  const conLlegada = <T extends { id: string; llegadaMarcadaEn?: string | null }>(paradas: T[]): T[] =>
    paradas.map((p) => ({ ...p, llegadaMarcadaEn: llegadaEnPantalla(p.id, p.llegadaMarcadaEn, cola) }))
  const detalles = conLlegada(conAccionesEnCola((hoja.detalles ?? []) as ParadaDto[], cola))
  const cobros = conLlegada(conAccionesCobroEnCola(paradasCobroDe(hoja) ?? [], cola))
  const proveedores = conLlegada(paradasProveedorDe(hoja) ?? [])
  return { detalles, cobros, proveedores, resumen: resumenRuta(detalles, cobros, orden, proveedores) }
}

/** The same route read straight from the phone, for whoever has no screen: a notice, a tap on it. */
export function rutaGuardada(usuarioId: string, hoja: ActiveHojaRuta): RutaEnElTelefono {
  const cola = leerCola(usuarioId).filter((a) => a.hojaDeRutaId === hoja.id)
  return rutaEnElTelefono(hoja, cola, useParadasPospuestas.getState().porHoja[hoja.id])
}

export interface ParadaPendiente {
  id: string
  /** The client or the supplier. */
  nombre: string
  donde: string
  punto: PuntoDelMapa | null
  /** When the driver arrived, as he sees it on the phone; `null`: not marked. */
  llegada: string | null
  /** Deliveries of one client and address are one visit; a collection or a supplier stop is its own. */
  visita: string
}

const quien = (i: ParadaDeCualquierTipo) => ('cobro' in i ? i.cobro : 'proveedor' in i ? i.proveedor : i.parada)

const comoPendiente = (i: ParadaDeCualquierTipo): ParadaPendiente => ({
  id: quien(i).id,
  nombre: 'proveedor' in i ? i.proveedor.proveedorNombre : 'cobro' in i ? i.cobro.clienteNombre : i.parada.clienteNombre,
  donde: dondeDeItem(i),
  punto: puntoDeItem(i),
  llegada: quien(i).llegadaMarcadaEn ?? null,
  visita: 'parada' in i ? claveDeVisita(i.parada) : quien(i).id,
})

/** Every stop still to be done, whatever its kind. */
export const paradasPendientes = ({ detalles, cobros, proveedores }: RutaEnElTelefono): ParadaPendiente[] =>
  [...detalles.map((parada) => ({ parada })), ...cobros.map((cobro) => ({ cobro })), ...proveedores.map((proveedor) => ({ proveedor }))]
    .filter((i) => !paradaHecha(i))
    .map(comoPendiente)

/**
 * "¡Llegué!" at a pending stop, at the time of the tap (`ahora`): goes to the queue with every pending order of the same
 * visit. The ones already marked keep their first time, and the ones left "para más tarde" wait for their own arrival,
 * unless the driver came back for one of them. Reads the phone as it is now, so a second tap adds nothing. Never throws:
 * not being able to store the time must not stop the delivery.
 */
export function marcarLlegada(usuarioId: string, hoja: ActiveHojaRuta, paradaId: string, ahora = Date.now()): void {
  conVisita(usuarioId, hoja, paradaId, (abierta, visita) => {
    const pospuestas = useParadasPospuestas.getState().porHoja[hoja.id]?.pospuestas ?? {}
    const deVuelta = abierta.id in pospuestas
    const paradaIds = visita.filter((p) => !p.llegada && (deVuelta || !(p.id in pospuestas))).map((p) => p.id)
    if (paradaIds.length > 0) encolarLlegada(usuarioId, { hojaDeRutaId: hoja.id, paradaIds, clienteNombre: abierta.nombre }, ahora)
  })
}

/** "Deshacer": the stop and the orders of the visit marked with it are not reached yet. */
export function deshacerLlegada(usuarioId: string, hoja: ActiveHojaRuta, paradaId: string, ahora = Date.now()): void {
  conVisita(usuarioId, hoja, paradaId, (abierta, visita) => {
    if (!abierta.llegada) return
    const hora = Date.parse(abierta.llegada)
    const paradaIds = visita.filter((p) => p.llegada && Date.parse(p.llegada) === hora).map((p) => p.id)
    encolarDeshacerLlegada(usuarioId, { hojaDeRutaId: hoja.id, paradaIds, clienteNombre: abierta.nombre }, ahora)
    noPreguntarEnEsteAcercamiento(hoja.id, abierta.visita)
  })
}

/** "Volver más tarde" at the door: the arrival notice does not ask for this visit until the driver leaves and comes back. */
export function callarAvisoDeLlegada(usuarioId: string, hoja: ActiveHojaRuta, paradaId: string): void {
  conVisita(usuarioId, hoja, paradaId, (abierta) => noPreguntarEnEsteAcercamiento(hoja.id, abierta.visita))
}

function conVisita(usuarioId: string, hoja: ActiveHojaRuta, paradaId: string, hacer: (abierta: ParadaPendiente, visita: ParadaPendiente[]) => void): void {
  if (!usuarioId) return
  try {
    const pendientes = paradasPendientes(rutaGuardada(usuarioId, hoja))
    const abierta = pendientes.find((p) => p.id === paradaId)
    if (abierta) hacer(abierta, pendientes.filter((p) => p.visita === abierta.visita))
  } catch (e) {
    logger.error(e)
  }
}
