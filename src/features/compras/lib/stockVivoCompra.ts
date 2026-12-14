import type { InfiniteData } from '@tanstack/react-query'
import type { CambioProducto } from '@/core/realtime/stockEnVivo'
import { aplicarCambiosAlCatalogo } from '@/features/venta-nueva/lib/avisoStockVivo'
import type { CatalogoStockItem } from '@/libs/api-client'

export interface PaginaCatalogo { items?: CatalogoStockItem[] | null }

/**
 * El catálogo paginado de la compra con lo que trae el aviso en cada fila: la misma regla que el catálogo de la venta
 * (`aplicarCambiosAlCatalogo`: con cantidades el `disponible` nuevo; sin ellas, solo si hay o no). Un producto que no
 * está cargado no cambia nada y sin filas afectadas se devuelve el mismo objeto (no re-renderiza).
 * El aviso trae `disponible` (actual menos reservado), no el stock real: el real se vuelve a pedir aparte.
 */
export function parchearCatalogoDeCompra<T extends PaginaCatalogo>(datos: InfiniteData<T>, cambios: CambioProducto[]): InfiniteData<T> {
  let toco = false
  const pages = datos.pages.map((pagina) => {
    if (!pagina.items) return pagina
    const r = aplicarCambiosAlCatalogo(pagina.items, cambios)
    if (r.items === pagina.items) return pagina
    toco = true
    return { ...pagina, items: r.items }
  })
  return toco ? { ...datos, pages } : datos
}
