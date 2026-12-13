import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { gestorStock, type GestorStock, type MensajeStock } from '@/core/realtime/stockEnVivo'
import { useStockEnVivo } from '@/core/realtime/useStockEnVivo'
import { useDepositoDeConsulta } from '@/features/catalogo/hooks/useDepositoDeConsulta'
import { invalidarStock } from '@/libs/api-client/invalidaciones'
import { productosKeys } from '@/libs/api-client'
import { parchearCatalogoDeCompra, type PaginaCatalogo } from '../lib/stockVivoCompra'

/** Raíz de las consultas del catálogo de la compra (`useInfiniteCatalogoStock`). */
const CLAVE_CATALOGO_COMPRA = [...productosKeys.all, 'catalogoStockInfinito'] as const
/** Un aviso suele venir en ráfaga (una venta toca varias filas): el stock real se vuelve a pedir una vez por ráfaga. */
export const ESPERA_REFRESCO_MS = 1_200

/**
 * Stock en vivo de la compra nueva (S-L4a), análogo a `useStockVivoVenta`: se suscribe al hub en el depósito de la
 * sesión (el mismo que recorta `catalogo-stock`, de donde sale el "Stock actual" de la tarjeta) y parchea la fila al
 * instante. El aviso trae `disponible` y no el stock real, así que con cantidades se vuelve a pedir lo que se ve
 * (una vez por ráfaga). Devuelve el estado de la conexión para el indicador "Stock en vivo".
 */
export function useStockVivoCompra(gestor: GestorStock = gestorStock) {
  const qc = useQueryClient()
  const depositoId = useDepositoDeConsulta()
  const depositos = useMemo(() => [depositoId], [depositoId])
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (temporizador.current) clearTimeout(temporizador.current) }, [])

  const alRefrescar = useCallback(() => { void invalidarStock(qc) }, [qc])

  const alCambio = useCallback((m: MensajeStock) => {
    qc.setQueriesData({ queryKey: CLAVE_CATALOGO_COMPRA }, (d: InfiniteData<PaginaCatalogo> | undefined) =>
      (d && Array.isArray(d.pages) ? parchearCatalogoDeCompra(d, m.productos) : d))
    // Sin cantidades (usuario sin CAP_VER_CANTIDADES_STOCK) no hay números que traer: alcanza el sí/no ya parcheado.
    if (!m.productos.some((p) => p.disponible !== undefined)) return
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => { temporizador.current = null; void invalidarStock(qc) }, ESPERA_REFRESCO_MS)
  }, [qc])

  const { enVivo, conexion } = useStockEnVivo({ depositoIds: depositos, alRefrescar, alCambio, gestor })
  return { enVivo, conexion }
}
