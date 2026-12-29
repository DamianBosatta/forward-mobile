import { Platform } from 'react-native'
import { plural } from '@/core/ui/plural'
import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import { PARADA_COBRO_COBRADA, PARADA_COBRO_NO_COBRADA, type ParadaCobro } from '@/features/cobros/paradaCobro'
import { PARADA_PROVEEDOR_HECHA, PARADA_PROVEEDOR_NO_HECHA, type ParadaProveedor } from './paradaProveedor'
import { agruparParadasPorCliente, enEspera, type GrupoParadas } from './agruparParadas'

export interface ParadaNumerada {
  parada: ParadaDto
  /** Posición en el recorrido (1, 2, 3…), en el orden que manda el servidor. */
  numero: number
}

/** Una parada de solo cobro con su número en el recorrido. */
export interface CobroNumerado {
  cobro: ParadaCobro
  numero: number
}

/** A supplier stop (retirar, pagar, otro) with its number in the route. */
export interface ProveedorNumerado {
  proveedor: ParadaProveedor
  numero: number
}

export type ItemRuta = ParadaNumerada | CobroNumerado | ProveedorNumerado

/** Id of the stop behind a route item, whatever its kind. */
export const idDeItem = (i: ItemRuta): string => ('cobro' in i ? i.cobro.id : 'proveedor' in i ? i.proveedor.id : i.parada.id)

/** A stop of any kind, with or without its number in the route. */
export type ParadaDeCualquierTipo = { parada: ParadaDto } | { cobro: ParadaCobro } | { proveedor: ParadaProveedor }

/** Where to go for a route item: the address (delivery, cobro) or the supplier's address. */
export const dondeDeItem = (i: ParadaDeCualquierTipo): string =>
  'cobro' in i ? (i.cobro.direccion ?? i.cobro.clienteNombre)
  : 'proveedor' in i ? (i.proveedor.direccion ?? i.proveedor.proveedorNombre)
  : i.parada.direccion

/** Una parada pendiente que el chofer dejó "para más tarde", con la hora (ms) en que la pospuso. */
export type ItemPospuesto = ItemRuta & { pospuestaA: number }

/**
 * El orden que el chofer arma en el teléfono (el servidor no lo sabe): paradas pospuestas con la hora en que se
 * pospusieron y la parada a la que eligió "Ir ahora". Solo mueve paradas pendientes; los números no cambian.
 */
export interface OrdenLocal {
  pospuestas: Readonly<Record<string, number>>
  irAhora: string | null
}

export const SIN_ORDEN_LOCAL: OrdenLocal = { pospuestas: {}, irAhora: null }

/** Dónde se dibuja la tarjeta de un grupo de pedidos: una sola vez, en la primera lista donde queda algo por cerrar. */
export type LugarDeGrupo = 'proxima' | 'despues' | 'pospuestas' | 'reportadas'

/** Un cliente con dos o más pedidos en la hoja: una visita, un remito por pedido. */
export interface GrupoDeRuta extends GrupoParadas {
  lugar: LugarDeGrupo
}

export interface ResumenRuta {
  /** Cuántas entregas tiene la ruta. Los cobros no suman: finalizar solo espera a las entregas. */
  total: number
  /** Entregas ya reportadas: entregadas o no entregadas. */
  hechas: number
  /** Paradas ya resueltas de cualquier tipo, hayan salido bien o no: el avance del chofer ("2 de 8 paradas"). */
  paradasHechas: number
  /** La próxima parada pendiente si es una entrega. */
  proxima: ParadaNumerada | null
  /** La próxima parada pendiente si es un cobro (solo con la numeración compartida). */
  proximaCobro: CobroNumerado | null
  /** The next pending stop if it is a supplier stop (shared numbering). */
  proximaProveedor: ProveedorNumerado | null
  despues: ItemRuta[]
  /** Pendientes que el chofer pospuso, en el orden en que las pospuso. Con nada más pendiente, la primera pasa a ser la próxima. */
  pospuestas: ItemPospuesto[]
  reportadas: ItemRuta[]
  /** Hay cobros entre las entregas (orden compartido del servidor nuevo); si no, los cobros van aparte, al final. */
  mixto: boolean
  /** Cuántas paradas tiene el viaje: entregas, cobros y proveedores, compartan o no un orden. */
  totalParadas: number
  /** Clientes con más de un pedido (los de un solo pedido no aparecen: se ven como siempre). */
  grupos: GrupoDeRuta[]
}

const reportada = (p: ParadaDto) => p.estado === EstadoParada.Entregado || p.estado === EstadoParada.NoEntregado
const proveedorHecho = (p: ParadaProveedor) => p.estado === PARADA_PROVEEDOR_HECHA || p.estado === PARADA_PROVEEDOR_NO_HECHA
const cobroHecho = (p: ParadaCobro) => p.estado === PARADA_COBRO_COBRADA || p.estado === PARADA_COBRO_NO_COBRADA

/** Is that stop already resolved, whatever its kind and how it ended? */
export const paradaHecha = (i: ParadaDeCualquierTipo): boolean =>
  ('cobro' in i ? cobroHecho(i.cobro) : 'proveedor' in i ? proveedorHecho(i.proveedor) : reportada(i.parada))

/**
 * ¿Hay que mezclar entregas y cobros en una sola lista? Solo cuando comparten un orden (juntos sus `orden` son
 * exactamente 1..N+M, sin repetir: lo que manda el servidor nuevo) Y algún cobro va antes de alguna entrega. Con los
 * números repetidos o con huecos (el servidor anterior numeraba las entregas con su orden sugerido y los cobros como
 * "cantidad de entregas + i + 1") no se mezcla nada: queda como hoy. Con los cobros todos al final tampoco hace falta:
 * los números de hoy ya coinciden con los de la oficina. Nunca se reordena por error.
 */
export function numeracionMezclada(entregas: readonly number[], cobros: readonly number[]): boolean {
  if (cobros.length === 0 || entregas.length === 0) return false
  const total = entregas.length + cobros.length
  const vistos = new Set([...entregas, ...cobros])
  if (vistos.size !== total) return false
  for (let n = 1; n <= total; n++) if (!vistos.has(n)) return false
  return Math.min(...cobros) < Math.max(...entregas)
}

/**
 * Arma la hoja de ruta del chofer: la próxima parada pendiente, las que siguen y las ya reportadas. Con `cobros` y el
 * orden compartido del servidor, es una sola lista con el número que ven la oficina y el manifiesto; con el orden del
 * servidor anterior las entregas se renumeran 1..N y los cobros siguen aparte, como siempre.
 */
export function resumenRuta(detalles: ParadaDto[], cobros: readonly ParadaCobro[] = [], orden: OrdenLocal = SIN_ORDEN_LOCAL, proveedores: readonly ParadaProveedor[] = []): ResumenRuta {
  const ordenadas = [...detalles].sort((a, b) => a.orden - b.orden)
  // Supplier stops only exist on the server with the shared order: with any, the route is one list (even with no deliveries).
  const mixto = proveedores.length > 0 || numeracionMezclada(ordenadas.map((p) => p.orden), cobros.map((c) => c.orden))
  const entregas: ItemRuta[] = ordenadas.map((parada, i) => ({ parada, numero: mixto ? parada.orden : i + 1 }))
  const todas: ItemRuta[] = mixto
    ? [...entregas, ...cobros.map((cobro) => ({ cobro, numero: cobro.orden })), ...proveedores.map((proveedor) => ({ proveedor, numero: proveedor.orden }))].sort((a, b) => a.numero - b.numero)
    : entregas
  const pendientes = todas.filter((i) => !paradaHecha(i))
  const hechas = todas.filter(paradaHecha)
  // Dos o más pedidos del mismo cliente y dirección son una visita: el 2.º no se habilita hasta cerrar el 1.º.
  const gruposBase = agruparParadasPorCliente(entregas.filter((i): i is ParadaNumerada => 'parada' in i)).filter((g) => g.miembros.length > 1)
  const grupoDeParada = new Map(gruposBase.flatMap((g) => g.miembros.map((m) => [m.parada.id, g] as const)))
  const enEsperaDeCierre = (i: ItemRuta) => {
    const g = 'parada' in i ? grupoDeParada.get(i.parada.id) : undefined
    return !!g && enEspera(g, (i as ParadaNumerada).parada.id)
  }
  // Los pedidos del mismo cliente van seguidos aunque la ruta los separe: al cerrar uno, el siguiente es el otro remito.
  const juntarGrupos = (items: ItemRuta[]): ItemRuta[] => {
    const salida: ItemRuta[] = []
    const puestos = new Set<ItemRuta>()
    for (const i of items) {
      if (puestos.has(i)) continue
      salida.push(i)
      puestos.add(i)
      const g = 'parada' in i ? grupoDeParada.get(i.parada.id) : undefined
      if (g) for (const otro of items) if ('parada' in otro && !puestos.has(otro) && grupoDeParada.get(otro.parada.id) === g) { salida.push(otro); puestos.add(otro) }
    }
    return salida
  }
  // Orden local: "Ir ahora" va primero; las pospuestas salen de la secuencia y siguen por la hora en que se pospusieron.
  const idDe = idDeItem
  const horaPospuesta = (i: ItemRuta) => orden.pospuestas[idDe(i)]
  const pospuestas = pendientes
    .flatMap((i) => (horaPospuesta(i) === undefined ? [] : [{ ...i, pospuestaA: horaPospuesta(i) } as ItemPospuesto]))
    .sort((a, b) => a.pospuestaA - b.pospuestaA)
  const enSecuencia = pendientes.filter((i) => horaPospuesta(i) === undefined)
  const elegida = enSecuencia.find((i) => idDe(i) === orden.irAhora && !enEsperaDeCierre(i))
  // Una visita ya empezada (el remito 1 cerrado) sigue antes que el resto: el 2.º se habilita en el acto.
  const empezada = (i: ItemRuta) => 'parada' in i && (grupoDeParada.get(i.parada.id)?.cerrados ?? 0) > 0
  const sinElegida = enSecuencia.filter((i) => i !== elegida)
  const secuencia = juntarGrupos([...(elegida ? [elegida] : []), ...sinElegida.filter(empezada), ...sinElegida.filter((i) => !empezada(i))])
  // Sin otra parada pendiente, las pospuestas pasan a ser la próxima: la ruta no termina con una pendiente.
  // Un pedido en espera de que se cierre el anterior nunca es la próxima.
  const proxima = secuencia.find((i) => !enEsperaDeCierre(i)) ?? pospuestas.find((i) => !enEsperaDeCierre(i))
  const resto = secuencia.filter((i) => i !== proxima)
  const aparte = pospuestas.filter((i) => i !== proxima)
  const idsDe = (items: ItemRuta[]) => new Set(items.map(idDe))
  const grupos: GrupoDeRuta[] = gruposBase.map((g) => {
    const tiene = (ids: Set<string>) => g.miembros.some((m) => ids.has(m.parada.id))
    const lugar: LugarDeGrupo =
      proxima && 'parada' in proxima && tiene(new Set([proxima.parada.id])) ? 'proxima'
      : tiene(idsDe(resto)) ? 'despues'
      : tiene(idsDe(aparte)) ? 'pospuestas'
      : 'reportadas'
    return { ...g, lugar }
  })
  // Con `mixto` los cobros ya están en `hechas`; si no, van en su propia lista.
  const cobrosAparteHechos = mixto ? 0 : cobros.filter(cobroHecho).length
  return {
    total: ordenadas.length,
    hechas: ordenadas.filter(reportada).length,
    paradasHechas: hechas.length + cobrosAparteHechos,
    proxima: proxima && 'parada' in proxima ? proxima : null,
    proximaCobro: proxima && 'cobro' in proxima ? proxima : null,
    proximaProveedor: proxima && 'proveedor' in proxima ? proxima : null,
    despues: resto,
    pospuestas: aparte,
    reportadas: hechas,
    mixto,
    totalParadas: ordenadas.length + cobros.length + proveedores.length,
    grupos,
  }
}

/** El avance del viaje, igual en la hoja de ruta y en "Entrega lista": "2 de 8 paradas". */
export const textoDeAvance = (hechas: number, total: number): string => `${hechas} de ${plural(total, 'parada', 'paradas')}`

/**
 * Lo que se le dice al chofer al pasar "Volver más tarde": cuál es la próxima parada. Si la pospuesta es la única
 * pendiente, sigue siendo la próxima y se le avisa que es la última. `resumen` ya lleva la parada pospuesta; si esa
 * parada ya no está pendiente en este viaje (se resolvió o el viaje es otro), no hay nada que avisar.
 */
export function avisoDePosponer(resumen: ResumenRuta, paradaId: string): string | null {
  const proxima = resumen.proxima ?? resumen.proximaCobro ?? resumen.proximaProveedor
  if (!proxima) return null
  const idDe = idDeItem
  if (idDe(proxima) === paradaId) return 'Es la última parada que te queda: sigue siendo la próxima.'
  if (!resumen.pospuestas.some((i) => idDe(i) === paradaId)) return null
  const donde = dondeDeItem(proxima)
  return `Quedó para más tarde. La próxima es la parada ${proxima.numero}: ${donde}.`
}

/** Lo que sigue después de una entrega: una entrega, un cobro (`numero` es `null` si los cobros van aparte) o nada. */
export type SiguienteParada = ParadaNumerada | ProveedorNumerado | { cobro: ParadaCobro; numero: number | null } | null

/** La próxima parada del viaje, sea entrega o cobro. `null` recién cuando no queda ninguna de las dos. */
export function siguienteParada(resumen: ResumenRuta, cobros: readonly ParadaCobro[]): SiguienteParada {
  const proxima = resumen.proxima ?? resumen.proximaCobro ?? resumen.proximaProveedor
  if (proxima) return proxima
  const cobro = cobros.find((c) => !cobroHecho(c))
  return cobro ? { cobro, numero: null } : null
}

interface Punto {
  latitud?: number | null
  longitud?: number | null
}

export interface PuntoDelMapa {
  latitud: number
  longitud: number
}

/** El punto del mapa; `null` sin punto válido. Sin ubicar como en el backend (`CoordenadasArgentina.SinUbicar`): falta una coordenada o alguna es 0. */
function puntoDelMapa({ latitud, longitud }: Punto): PuntoDelMapa | null {
  if (typeof latitud !== 'number' || typeof longitud !== 'number') return null
  if (!(Math.abs(latitud) <= 90) || !(Math.abs(longitud) <= 180) || latitud === 0 || longitud === 0) return null
  return { latitud, longitud }
}

/** El punto del mapa de una parada; `null` si no está ubicada. */
export const puntoDeItem = (i: ParadaDeCualquierTipo): PuntoDelMapa | null =>
  puntoDelMapa('cobro' in i ? i.cobro : 'proveedor' in i ? i.proveedor : i.parada)

const comoDestino = (p: PuntoDelMapa | null) => (p ? `${p.latitud},${p.longitud}` : null)

/** A dónde guía Google Maps para una parada: su punto del mapa; sin punto, la dirección escrita. */
export function destinoDeGuia(i: ParadaDeCualquierTipo): string {
  return comoDestino(puntoDeItem(i)) ?? dondeDeItem(i)
}

/** El depósito DEL VIAJE (nunca el del perfil). `null`: la hoja no lo trae y no se ofrece volver. */
export function destinoDelDeposito(viaje: { depositoDireccion?: string | null; depositoLatitud?: number | null; depositoLongitud?: number | null }): string | null {
  return comoDestino(puntoDelMapa({ latitud: viaje.depositoLatitud, longitud: viaje.depositoLongitud })) ?? (viaje.depositoDireccion?.trim() || null)
}

/**
 * Abre el mapa del teléfono con el camino hasta el destino. Con `guiar`, abre Google Maps ya navegando (en los dos
 * sistemas: el enlace universal de Google, con `dir_action=navigate` y sin origen, sale desde donde está el camión).
 */
export function urlComoLlegar(direccion: string, { guiar = false }: { guiar?: boolean } = {}): string {
  const destino = encodeURIComponent(direccion.trim())
  if (guiar) return `https://www.google.com/maps/dir/?api=1&destination=${destino}&travelmode=driving&dir_action=navigate`
  return Platform.OS === 'ios'
    ? `maps://?daddr=${destino}`
    : `https://www.google.com/maps/dir/?api=1&destination=${destino}`
}

/** `tel:` con solo los dígitos (y el + inicial); `null` si no hay un número para marcar. */
export function urlLlamar(telefono: string | null | undefined): string | null {
  const limpio = (telefono ?? '').trim().replace(/(?!^\+)[^\d]/g, '')
  return /\d{6,}/.test(limpio) ? `tel:${limpio}` : null
}

/** Motivos de la lámina ChoferNoEntrega. El servidor guarda el texto tal cual. */
export const MOTIVOS_NO_ENTREGA = [
  'Cerrado o sin nadie',
  'El cliente rechazó la mercadería',
  'Dirección incorrecta',
  'Otro',
] as const

/** La línea de apoyo de cada motivo (chofer-02b-no-entregado). Los códigos que viajan al servidor son los de arriba. */
export const DETALLE_MOTIVO_NO_ENTREGA: Record<(typeof MOTIVOS_NO_ENTREGA)[number], string> = {
  'Cerrado o sin nadie': 'No había quién recibiera',
  'El cliente rechazó la mercadería': 'No la quiso recibir',
  'Dirección incorrecta': 'No encontraste el lugar',
  Otro: 'Contanos qué pasó',
}
