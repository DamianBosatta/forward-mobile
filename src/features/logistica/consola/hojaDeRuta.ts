import { Platform } from 'react-native'
import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import { PARADA_COBRO_COBRADA, PARADA_COBRO_NO_COBRADA, type ParadaCobro } from '@/features/cobros/paradaCobro'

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

export type ItemRuta = ParadaNumerada | CobroNumerado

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

export interface ResumenRuta {
  /** Cuántas entregas tiene la ruta: es el total del "2 de 8 entregadas". Los cobros no suman. */
  total: number
  /** Paradas ya reportadas: entregadas o no entregadas. */
  hechas: number
  /** Solo las entregadas: es lo que dice "2 de 8 entregadas" (chofer-01-viaje). */
  entregadas: number
  /** La próxima parada pendiente si es una entrega. */
  proxima: ParadaNumerada | null
  /** La próxima parada pendiente si es un cobro (solo con la numeración compartida). */
  proximaCobro: CobroNumerado | null
  despues: ItemRuta[]
  /** Pendientes que el chofer pospuso, en el orden en que las pospuso. Con nada más pendiente, la primera pasa a ser la próxima. */
  pospuestas: ItemPospuesto[]
  reportadas: ItemRuta[]
  /** Hay cobros entre las entregas (orden compartido del servidor nuevo); si no, los cobros van aparte, al final. */
  mixto: boolean
  /** Cuántas paradas tiene el recorrido que se muestra: con orden compartido entregas + cobros. */
  totalParadas: number
}

const reportada = (p: ParadaDto) => p.estado === EstadoParada.Entregado || p.estado === EstadoParada.NoEntregado
const cobroHecho = (p: ParadaCobro) => p.estado === PARADA_COBRO_COBRADA || p.estado === PARADA_COBRO_NO_COBRADA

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
export function resumenRuta(detalles: ParadaDto[], cobros: readonly ParadaCobro[] = [], orden: OrdenLocal = SIN_ORDEN_LOCAL): ResumenRuta {
  const ordenadas = [...detalles].sort((a, b) => a.orden - b.orden)
  const mixto = numeracionMezclada(ordenadas.map((p) => p.orden), cobros.map((c) => c.orden))
  const entregas: ItemRuta[] = ordenadas.map((parada, i) => ({ parada, numero: mixto ? parada.orden : i + 1 }))
  const todas: ItemRuta[] = mixto
    ? [...entregas, ...cobros.map((cobro) => ({ cobro, numero: cobro.orden }))].sort((a, b) => a.numero - b.numero)
    : entregas
  const estaHecha = (i: ItemRuta) => ('cobro' in i ? cobroHecho(i.cobro) : reportada(i.parada))
  const pendientes = todas.filter((i) => !estaHecha(i))
  const hechas = todas.filter(estaHecha)
  // Orden local: "Ir ahora" va primero; las pospuestas salen de la secuencia y siguen por la hora en que se pospusieron.
  const idDe = (i: ItemRuta) => ('cobro' in i ? i.cobro.id : i.parada.id)
  const horaPospuesta = (i: ItemRuta) => orden.pospuestas[idDe(i)]
  const pospuestas = pendientes
    .flatMap((i) => (horaPospuesta(i) === undefined ? [] : [{ ...i, pospuestaA: horaPospuesta(i) } as ItemPospuesto]))
    .sort((a, b) => a.pospuestaA - b.pospuestaA)
  const enSecuencia = pendientes.filter((i) => horaPospuesta(i) === undefined)
  const elegida = enSecuencia.find((i) => idDe(i) === orden.irAhora)
  const secuencia = elegida ? [elegida, ...enSecuencia.filter((i) => i !== elegida)] : enSecuencia
  // Sin otra parada pendiente, las pospuestas pasan a ser la próxima: la ruta no termina con una pendiente.
  const proxima = secuencia[0] ?? pospuestas[0]
  const resto = secuencia.length > 0 ? secuencia.slice(1) : []
  const aparte = secuencia.length > 0 ? pospuestas : pospuestas.slice(1)
  const reportadasEntrega = ordenadas.filter(reportada)
  return {
    total: ordenadas.length,
    hechas: reportadasEntrega.length,
    entregadas: reportadasEntrega.filter((p) => p.estado === EstadoParada.Entregado).length,
    proxima: proxima && 'parada' in proxima ? proxima : null,
    proximaCobro: proxima && 'cobro' in proxima ? proxima : null,
    despues: resto,
    pospuestas: aparte,
    reportadas: hechas,
    mixto,
    totalParadas: mixto ? todas.length : ordenadas.length,
  }
}

/**
 * Lo que se le dice al chofer al pasar "Volver más tarde": cuál es la próxima parada. Si la pospuesta es la única
 * pendiente, sigue siendo la próxima y se le avisa que es la última. `resumen` ya lleva la parada pospuesta; si esa
 * parada ya no está pendiente en este viaje (se resolvió o el viaje es otro), no hay nada que avisar.
 */
export function avisoDePosponer(resumen: ResumenRuta, paradaId: string): string | null {
  const proxima = resumen.proxima ?? resumen.proximaCobro
  if (!proxima) return null
  const idDe = (i: ItemRuta) => ('cobro' in i ? i.cobro.id : i.parada.id)
  if (idDe(proxima) === paradaId) return 'Es la última parada que te queda: sigue siendo la próxima.'
  if (!resumen.pospuestas.some((i) => idDe(i) === paradaId)) return null
  const donde = 'cobro' in proxima ? (proxima.cobro.direccion ?? proxima.cobro.clienteNombre) : proxima.parada.direccion
  return `Quedó para más tarde. La próxima es la parada ${proxima.numero}: ${donde}.`
}

/** Lo que sigue después de una entrega: una entrega, un cobro (`numero` es `null` si los cobros van aparte) o nada. */
export type SiguienteParada = ParadaNumerada | { cobro: ParadaCobro; numero: number | null } | null

/** La próxima parada del viaje, sea entrega o cobro. `null` recién cuando no queda ninguna de las dos. */
export function siguienteParada(resumen: ResumenRuta, cobros: readonly ParadaCobro[]): SiguienteParada {
  const proxima = resumen.proxima ?? resumen.proximaCobro
  if (proxima) return proxima
  const cobro = cobros.find((c) => !cobroHecho(c))
  return cobro ? { cobro, numero: null } : null
}

/** Abre el mapa del teléfono con el camino hasta la dirección de la parada. */
export function urlComoLlegar(direccion: string): string {
  const destino = encodeURIComponent(direccion.trim())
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
