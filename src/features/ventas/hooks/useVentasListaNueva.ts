import { useEffect, useMemo, useState } from 'react'
import { useFiltroPersistente } from '@/core/hooks/useFiltroPersistente'
import { diaArgentina } from '@/core/utils/fecha'
import { useBorradoresVentaMios, useInfiniteVentas, useVentasResumen } from '@/libs/api-client/ventas'
import { itemsCargados, totalDelServidor } from '@/features/listas/lib/contador'
import { contadorVentas, totalesDeLaLista } from '../lib/resumenVentas'
import { useAlLlegarFiltro, type FiltroVentasRuta } from '@/features/listas/lib/filtroDeRuta'
import { useBorradoresSinVacios } from './useBorradoresSinVacios'
import type { EstadoVenta, Venta } from '@/libs/api-client'

export type PestanaVentas = 'presupuestos' | 'pedidos' | 'borradores'
export type PeriodoVentas = 'hoy' | '7d' | '30d' | 'todo'
export type FiltroEstado = 'todos' | EstadoVenta

/** Lo que la lista muestra al abrirla sin filtros: todos los estados, los últimos 30 días. "Limpiar" vuelve acá. */
export const ESTADO_POR_DEFECTO: FiltroEstado = 'todos'
export const PERIODO_POR_DEFECTO: PeriodoVentas = '30d'

/** TipoOperacionVenta del servidor: 1 = Presupuesto, 2 = Pedido. */
const TIPO: Record<Exclude<PestanaVentas, 'borradores'>, number> = { presupuestos: 1, pedidos: 2 }
const ESPERA_BUSQUEDA_MS = 400

/**
 * Desde qué día pedir (yyyy-MM-dd). El servidor lo toma como día de Argentina
 * (`ArgentinaClock.StartOfBusinessDayUtc`), así que se manda el día argentino, no el del teléfono.
 */
export function fechaDesdePeriodo(periodo: PeriodoVentas, hoy: Date = new Date()): string | undefined {
  const dias = { hoy: 0, '7d': 6, '30d': 29, todo: null }[periodo]
  return dias === null ? undefined : diaArgentina(hoy.getTime() - dias * 24 * 60 * 60 * 1000)
}

/**
 * Lista de ventas con el formato nuevo (Bloque 9A, PR 2.1). `filtroDeRuta`: el de una fila de Inicio. Todo filtro va al servidor:
 * tipo, estado, período y búsqueda. Nada se filtra sobre las páginas cargadas, así que el
 * contador "Mostrando N de M" vale con cualquier filtro. El resumen se pide con los mismos filtros
 * y pone el importe del filtro ("· $ X").
 */
export function useVentasListaNueva(filtroDeRuta: FiltroVentasRuta | null = null) {
  const [pestana, setPestana] = useFiltroPersistente<PestanaVentas>('ventas.pestana', filtroDeRuta?.tipo ?? 'pedidos')
  const [estado, setEstado] = useFiltroPersistente<FiltroEstado>('ventas.estado', filtroDeRuta?.estado ?? ESTADO_POR_DEFECTO)
  // Desde Inicio, todo el período: Inicio cuenta sin fecha.
  const [periodo, setPeriodo] = useFiltroPersistente<PeriodoVentas>('ventas.periodo', filtroDeRuta ? 'todo' : PERIODO_POR_DEFECTO)
  const [busqueda, setBusqueda] = useFiltroPersistente('ventas.busqueda', '')
  const [busquedaEnviada, setBusquedaEnviada] = useState('')
  useAlLlegarFiltro(filtroDeRuta, (f) => {
    setPestana(f.tipo)
    setEstado(f.estado)
    setPeriodo('todo')
    setBusqueda('')
    setBusquedaEnviada('')
  })

  useEffect(() => {
    const t = setTimeout(() => setBusquedaEnviada(busqueda.trim()), ESPERA_BUSQUEDA_MS)
    return () => clearTimeout(t)
  }, [busqueda])

  const esBorradores = pestana === 'borradores'
  const filtro = {
    tipoOperacion: TIPO[esBorradores ? 'pedidos' : pestana],
    estado: estado === 'todos' ? undefined : estado,
    fechaDesde: fechaDesdePeriodo(periodo),
    searchTerm: busquedaEnviada.length >= 2 ? busquedaEnviada : undefined,
  }
  const ventas = useInfiniteVentas({ pageSize: 20, ...filtro }, { enabled: !esBorradores })
  const resumen = useVentasResumen(filtro, { enabled: !esBorradores })
  const borradoresQuery = useBorradoresVentaMios(esBorradores)
  const borradores = useBorradoresSinVacios(borradoresQuery)

  const items = useMemo(() => itemsCargados<Venta>(ventas.data?.pages), [ventas.data])
  const contador = contadorVentas(items.length, totalDelServidor(ventas.data?.pages))

  return {
    pestana, setPestana,
    estado, setEstado,
    periodo, setPeriodo,
    busqueda, setBusqueda,
    ventas: items,
    contador,
    /** Tarjeta de totales de la lista (vendido sin anuladas y por autorizar); null sin resumen filtrado. */
    totales: esBorradores ? null : totalesDeLaLista(resumen.data, filtro.tipoOperacion),
    ventasQuery: ventas,
    /** Deslizar para actualizar trae de nuevo la lista y su resumen, para que el contador no quede viejo. */
    refrescar: () => Promise.all([ventas.refetch(), resumen.refetch()]),
    borradores,
    borradoresQuery,
  }
}
