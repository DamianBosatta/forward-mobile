import { useCallback, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { gestorStock, type CambioProducto, type GestorStock, type MensajeStock } from '@/core/realtime/stockEnVivo'
import { useStockEnVivo } from '@/core/realtime/useStockEnVivo'
import type { LineaCarrito } from '../lib/carrito'
import { aplicarCambiosAlCatalogo, avisoDeStock } from '../lib/avisoStockVivo'
import { claveCatalogo } from './useCatalogoVenta'
import { useDepositoAjenoDeVenta, useDepositoDeVenta } from './useDepositoDeVenta'
import { invalidarCatalogoDeVenta, invalidarStock } from '@/libs/api-client/invalidaciones'

/**
 * Stock en vivo de la venta nueva (F4, S1/S2): mantiene fresco el catálogo que muestra la venta y avisa,
 * por línea, cuando cambia el stock de un producto ya cargado. Avisa y deja seguir: no bloquea nada.
 */
export function useStockVivoVenta(lineas: LineaCarrito[], gestor: GestorStock = gestorStock) {
  const qc = useQueryClient()
  const depositoId = useDepositoDeVenta()
  const ajeno = useDepositoAjenoDeVenta()
  const depositos = useMemo(() => [depositoId], [depositoId])
  // Lo último que llegó de cada producto.
  const [cambios, setCambios] = useState<Record<string, CambioProducto>>({})

  const alRefrescar = useCallback(() => {
    // Lo que cambió con la conexión cortada no se avisó: se vuelve a pedir y los avisos viejos ya no valen.
    setCambios({})
    void invalidarStock(qc)
    void invalidarCatalogoDeVenta(qc)
  }, [qc])

  const alCambio = useCallback((m: MensajeStock) => {
    setCambios((previos) => ({ ...previos, ...Object.fromEntries(m.productos.map((p) => [p.productoId, p])) }))
    if (m.productos.every((p) => p.disponible !== undefined)) {
      qc.setQueryData(claveCatalogo(ajeno), (d: Parameters<typeof aplicarCambiosAlCatalogo>[0] | undefined) => (d ? aplicarCambiosAlCatalogo(d, m.productos) : d))
    } else {
      // Sin números no hay qué poner en la fila: se vuelve a pedir.
      void invalidarStock(qc)
      void invalidarCatalogoDeVenta(qc)
    }
  }, [qc, ajeno])

  const { enVivo, conexion } = useStockEnVivo({ depositoIds: depositos, alRefrescar, alCambio, gestor })

  const avisos = useMemo(() => {
    const r: Record<string, string> = {}
    for (const l of lineas) {
      const c = cambios[l.productoId]
      const texto = c ? avisoDeStock(c, l) : null
      if (texto) r[l.productoId] = texto
    }
    return r
  }, [lineas, cambios])

  return { enVivo, conexion, avisos }
}
