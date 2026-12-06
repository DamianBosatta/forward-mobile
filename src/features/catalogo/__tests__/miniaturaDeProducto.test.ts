import { urlMiniaturaDeProducto } from '../lib/miniaturaDeProducto'

// MP-02: las listas muestran la miniatura (400 px) y no la foto original (hasta 2 MB). Misma regla que la web (WR-02).
describe('urlMiniaturaDeProducto', () => {
  it('apunta una foto subida con miniatura a su miniatura', () => {
    expect(urlMiniaturaDeProducto('https://pub.r2.dev/products/m-0f8c2d1e-aa.jpg')).toBe('https://pub.r2.dev/products/thumbs/m-0f8c2d1e-aa.jpg')
  })

  it('deja como están las fotos viejas, que no tienen miniatura', () => {
    expect(urlMiniaturaDeProducto('https://pub.r2.dev/products/0f8c2d1e-aa.jpg')).toBe('https://pub.r2.dev/products/0f8c2d1e-aa.jpg')
  })

  it('deja como están las fotos de otras carpetas u otros hosts', () => {
    expect(urlMiniaturaDeProducto('https://pub.r2.dev/avatars/m-1.png')).toBe('https://pub.r2.dev/avatars/m-1.png')
    expect(urlMiniaturaDeProducto('https://example.com/img/products-m-1.png')).toBe('https://example.com/img/products-m-1.png')
  })

  it('sin foto devuelve null', () => {
    expect(urlMiniaturaDeProducto(null)).toBeNull()
    expect(urlMiniaturaDeProducto(undefined)).toBeNull()
    expect(urlMiniaturaDeProducto('')).toBeNull()
  })
})
