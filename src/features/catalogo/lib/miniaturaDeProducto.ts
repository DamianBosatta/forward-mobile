/**
 * MP-02: las listas muestran la miniatura de la foto del producto, no el original (hasta 2 MB por foto).
 * Es la misma regla que la web (`productThumbnailUrl`, WR-02): la API guarda una foto subida con
 * `POST /api/v1/Media/upload-product` como `products/m-<id>.<ext>` y su miniatura (lado mayor de 400 px, mismo
 * formato) como `products/thumbs/m-<id>.<ext>`. Las fotos anteriores no tienen prefijo `m-` ni miniatura: se
 * muestran como están. El original queda para el detalle.
 */
const SUBIDA_CON_MINIATURA = /\/products\/(m-[^/]+)$/

export function urlMiniaturaDeProducto(url: string | null | undefined): string | null {
  if (!url) return null
  return url.replace(SUBIDA_CON_MINIATURA, '/products/thumbs/$1')
}
