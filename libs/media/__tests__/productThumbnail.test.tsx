/**
 * Audit 10, MP-01: lists and cards show the product photo's thumbnail (longest side 400 px), not the
 * original (up to 2 MB). The API stores a photo uploaded as `products/m-<id>.<ext>` and its thumbnail as
 * `products/thumbs/m-<id>.<ext>`; photos from before WR-02 have no `m-` prefix and no thumbnail.
 * Same rule as `productThumbnailUrl` on the web (`apps/web/src/shared/lib/product-thumbnail.ts`).
 */
import { act, renderHook } from '@testing-library/react-native'
import { productThumbnailUrl, useFotoDeProducto } from '../productThumbnail'

describe('productThumbnailUrl', () => {
  it('rewrites an uploaded photo (m- prefix) to its thumbnail', () => {
    expect(productThumbnailUrl('https://cdn.test/products/m-abc123.jpg')).toBe('https://cdn.test/products/thumbs/m-abc123.jpg')
  })

  it('leaves photos without the m- prefix as they are: they have no thumbnail', () => {
    expect(productThumbnailUrl('https://cdn.test/products/abc123.jpg')).toBe('https://cdn.test/products/abc123.jpg')
  })

  it('does not rewrite a URL that is already a thumbnail or lives in another folder', () => {
    expect(productThumbnailUrl('https://cdn.test/products/thumbs/m-abc.jpg')).toBe('https://cdn.test/products/thumbs/m-abc.jpg')
    expect(productThumbnailUrl('https://cdn.test/entregas/m-abc.jpg')).toBe('https://cdn.test/entregas/m-abc.jpg')
  })
})

describe('useFotoDeProducto', () => {
  const url = 'https://cdn.test/products/m-abc.jpg'

  it('starts with the thumbnail', () => {
    const { result } = renderHook(() => useFotoDeProducto(url))
    expect(result.current.uri).toBe('https://cdn.test/products/thumbs/m-abc.jpg')
  })

  it('falls back to the original when the thumbnail fails, and to nothing when that fails too', () => {
    const { result } = renderHook(() => useFotoDeProducto(url))
    act(() => result.current.onError())
    expect(result.current.uri).toBe(url)
    act(() => result.current.onError())
    expect(result.current.uri).toBeNull()
  })

  it('starts over when the card is recycled for another product', () => {
    const { result, rerender } = renderHook(({ u }: { u: string }) => useFotoDeProducto(u), { initialProps: { u: url } })
    act(() => result.current.onError())
    rerender({ u: 'https://cdn.test/products/m-otra.jpg' })
    expect(result.current.uri).toBe('https://cdn.test/products/thumbs/m-otra.jpg')
  })

  it('has no photo without a URL', () => {
    expect(renderHook(() => useFotoDeProducto(null)).result.current.uri).toBeNull()
    expect(renderHook(() => useFotoDeProducto(undefined)).result.current.uri).toBeNull()
  })
})
