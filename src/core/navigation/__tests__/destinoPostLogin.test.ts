import { guardarDestino, marcarCierreManual, rutaConParametros, tomarDestino } from '../destinoPostLogin'

/**
 * MA-07 (auditoría 10): el destino que se guarda antes de ir a /login. Solo rutas internas, una sola vez, y nada que
 * sobreviva a un cierre de sesión elegido por la persona.
 */
beforeEach(() => {
  tomarDestino()
})

describe('destino después del ingreso', () => {
  it('devuelve lo guardado una sola vez', () => {
    guardarDestino('/ventas/abc')
    expect(tomarDestino()).toBe('/ventas/abc')
    expect(tomarDestino()).toBeNull()
  })

  it('sin destino devuelve null (el ingreso va a Inicio)', () => {
    expect(tomarDestino()).toBeNull()
  })

  it('el último destino guardado es el que vale', () => {
    guardarDestino('/ventas/abc')
    guardarDestino('/compras/9')
    expect(tomarDestino()).toBe('/compras/9')
  })

  it.each(['/login', '/login?x=1', '/login/otra', '', 'https://sitio.malo', '//sitio.malo', 'javascript:alert(1)', 'ventas', '/a\\b'])(
    'no guarda %p',
    (ruta) => {
      guardarDestino(ruta)
      expect(tomarDestino()).toBeNull()
    },
  )

  it('un cierre de sesión elegido por la persona borra el destino y no deja guardar el de la salida', () => {
    guardarDestino('/ventas/abc')
    marcarCierreManual()
    guardarDestino('/ventas/abc')
    expect(tomarDestino()).toBeNull()
    guardarDestino('/compras/9')
    expect(tomarDestino()).toBe('/compras/9')
  })
})

describe('rutaConParametros', () => {
  it('suma los parámetros como consulta, con los valores repetidos y sin los vacíos', () => {
    expect(rutaConParametros('/ventas/abc', { tab: 'pagos', q: ['a', 'b'], nada: undefined })).toBe('/ventas/abc?tab=pagos&q=a&q=b')
  })

  it('sin parámetros deja la ruta tal cual', () => {
    expect(rutaConParametros('/ventas')).toBe('/ventas')
  })
})
