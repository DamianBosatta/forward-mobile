import { useState } from 'react'

/**
 * Lists and cards show the product photo's thumbnail, not the original (up to 2 MB per photo).
 *
 * The API stores a photo uploaded through `POST /api/v1/Media/upload-product` as `products/m-<id>.<ext>`
 * and its thumbnail (longest side 400 px, same format) as `products/thumbs/m-<id>.<ext>`. Photos uploaded
 * before that have no `m-` prefix and no thumbnail, so they are shown as they are. The original stays for
 * the detail views (the product sheet).
 *
 * Same rule as `productThumbnailUrl` on the web (`apps/web/src/shared/lib/product-thumbnail.ts`); it lives
 * outside `@forward/reglas`, so this copy has no hash check: change both together.
 */
const UPLOADED_WITH_THUMBNAIL = /\/products\/(m-[^/]+)$/

export function productThumbnailUrl(url: string): string {
  return url.replace(UPLOADED_WITH_THUMBNAIL, '/products/thumbs/$1')
}

/**
 * Photo of a product in a card: the thumbnail first; if it fails to load, the original; if that fails
 * too, `null` (the card draws the product icon). Starts over when the card is recycled for another URL.
 */
export function useFotoDeProducto(url?: string | null): { uri: string | null; onError: () => void } {
  const [fallos, setFallos] = useState<{ url?: string | null; cantidad: number }>({ url, cantidad: 0 })
  const cantidad = fallos.url === url ? fallos.cantidad : 0
  const onError = () => setFallos({ url, cantidad: cantidad + 1 })
  if (!url) return { uri: null, onError }
  const miniatura = productThumbnailUrl(url)
  // Without a thumbnail (older photo) there is a single source to try.
  const intentos = miniatura === url ? 1 : 2
  if (cantidad >= intentos) return { uri: null, onError }
  return { uri: cantidad === 0 ? miniatura : url, onError }
}
