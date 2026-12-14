import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import { normalizarBusqueda } from '@/core/utils/texto'

/** Una entrega con su número en el recorrido (el mismo que arma `resumenRuta`). */
export interface ParadaConNumero {
  parada: ParadaDto
  numero: number
}

/** Los pedidos de un mismo cliente y dirección: una sola visita, un remito por pedido. */
export interface GrupoParadas {
  clave: string
  /** Los pedidos en el orden de la ruta: el 1.º se cierra antes de habilitar el 2.º. */
  miembros: ParadaConNumero[]
  /** Cuántos ya se cerraron (entregados o no entregados). */
  cerrados: number
  completo: boolean
}

const reportada = (p: ParadaDto) => p.estado === EstadoParada.Entregado || p.estado === EstadoParada.NoEntregado

const limpio = (texto: string | null | undefined) =>
  normalizarBusqueda(texto ?? '')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim()

/**
 * Clave de visita. El `ParadaDto` no trae el id del cliente, así que se usa nombre + dirección sin acentos,
 * mayúsculas ni puntuación. Sin dirección no se agrupa nada (la clave es la propia parada).
 */
export function claveDeVisita(p: ParadaDto): string {
  const direccion = limpio(p.direccion)
  return direccion ? `${limpio(p.clienteNombre)}|${direccion}` : `parada:${p.id}`
}

/**
 * Agrupa las entregas del mismo cliente y dirección, sean o no consecutivas en la ruta. Los grupos salen en el orden
 * de su primer pedido y los pedidos de cada grupo en el orden de la ruta (`orden`). Una parada sola es un grupo de uno.
 */
export function agruparParadasPorCliente(paradas: readonly ParadaConNumero[]): GrupoParadas[] {
  const grupos = new Map<string, ParadaConNumero[]>()
  for (const item of [...paradas].sort((a, b) => a.parada.orden - b.parada.orden)) {
    const clave = claveDeVisita(item.parada)
    grupos.set(clave, [...(grupos.get(clave) ?? []), item])
  }
  return [...grupos].map(([clave, miembros]) => {
    const cerrados = miembros.filter((m) => reportada(m.parada)).length
    return { clave, miembros, cerrados, completo: cerrados === miembros.length }
  })
}

/**
 * Un pedido está en espera mientras algún anterior de su grupo no se cierre (entregado o no entregado, da igual).
 * Lo encolado sin señal ya llega como cerrado (`conAccionesEnCola`), así que cuenta.
 */
export function enEspera(grupo: GrupoParadas, paradaId: string): boolean {
  const i = grupo.miembros.findIndex((m) => m.parada.id === paradaId)
  return i > 0 && grupo.miembros.slice(0, i).some((m) => !reportada(m.parada))
}
