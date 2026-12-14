import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/features/auth/store/auth.store'
import type { LineaParada } from '@/libs/api-client/logistica'
import { encolarAccion, leerCola, quitarDeCola, type DatosAccion } from '../cola/colaConsola'
import { enviarPendientesConsola } from '../cola/enviarConsola'
import { armarEntrega, clasificarFalloEntrega, filasDeDevolucion, topesPorLinea, type FormEntrega } from '../consola/entrega'
import { razonDevolucion, razonDevolucionPaso } from '../consola/pasosEntrega'

/**
 * Owner decision (2026-12-13, "Cantidad por línea", "Solo las vendidas"): for a line with fragrances the driver says
 * only how many units of the LINE come back; the office splits them later. Products without fragrances are unchanged.
 */

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (url: string, body?: unknown, opciones?: unknown) => mockPost(url, body, opciones) },
}))

const renglon = (o: Partial<LineaParada> & { ventaDetalleId: string }): LineaParada => ({
  productoId: `prod-${o.ventaDetalleId}`, productoNombre: 'Producto', cantidadVendida: 1, cantidadDevuelta: 0, cantidadDisponible: 1, ...o,
}) as LineaParada

const SUAVIZANTE = 'linea-suavizante'
const RENGLONES: LineaParada[] = [
  renglon({ ventaDetalleId: 'd1', productoNombre: 'Aceite 900 ml', cantidadVendida: 6, cantidadDisponible: 6 }),
  renglon({ ventaDetalleId: 'f1', productoNombre: 'Suavizante Lavanda', productoPadreId: SUAVIZANTE, lineaNombre: 'Suavizante', fraganciaNombre: 'Lavanda', cantidadVendida: 3, cantidadDisponible: 3 }),
  renglon({ ventaDetalleId: 'f2', productoNombre: 'Suavizante Vainilla', productoPadreId: SUAVIZANTE, lineaNombre: 'Suavizante', fraganciaNombre: 'Vainilla', cantidadVendida: 4, cantidadDisponible: 2, cantidadDevuelta: 2 }),
  renglon({ ventaDetalleId: 'f3', productoNombre: 'Suavizante Coco', productoPadreId: SUAVIZANTE, lineaNombre: 'Suavizante', fraganciaNombre: 'Coco', cantidadVendida: 1, cantidadDisponible: 0, cantidadDevuelta: 1 }),
]

const base: FormEntrega = { receptor: 'Abel', observaciones: '', remitoUrl: null, lineas: [], devolucion: {} }
const ctx = { exigeFotoRemito: false, disponibles: { d1: 6, f1: 3, f2: 2, f3: 0 }, disponiblesPorLinea: { [SUAVIZANTE]: 5 } }

describe('filasDeDevolucion: one row per fragrance line', () => {
  it('groups the returnable fragrances of a line in a single row and keeps plain products as they are', () => {
    const filas = filasDeDevolucion(RENGLONES)
    expect(filas).toHaveLength(2)
    expect(filas[0]).toMatchObject({ tipo: 'renglon', renglon: { ventaDetalleId: 'd1' } })
    expect(filas[1]).toEqual(expect.objectContaining({ tipo: 'linea', productoPadreId: SUAVIZANTE, lineaNombre: 'Suavizante', vendida: 8, disponible: 5 }))
  })

  it('drops a fragrance line with nothing left to return and a plain product with nothing left', () => {
    const agotadas = [
      renglon({ ventaDetalleId: 'd1', cantidadDisponible: 0 }),
      renglon({ ventaDetalleId: 'f3', productoPadreId: SUAVIZANTE, lineaNombre: 'Suavizante', cantidadDisponible: 0 }),
    ]
    expect(filasDeDevolucion(agotadas)).toEqual([])
  })

  it('topesPorLinea: what can still come back from each line', () => {
    expect(topesPorLinea(RENGLONES)).toEqual({ [SUAVIZANTE]: 5 })
  })
})

describe('armarEntrega: porRepartir', () => {
  it('sends one quantity per line in porRepartir and no fragrance in items', () => {
    const r = armarEntrega({ ...base, devolucion: { d1: '2' }, devolucionPorLinea: { [SUAVIZANTE]: '4' } }, ctx)
    expect(r).toMatchObject({ entrega: { devolucion: { items: [{ ventaDetalleId: 'd1', cantidad: 2 }], porRepartir: [{ productoPadreId: SUAVIZANTE, cantidad: 4 }] } } })
  })

  it('a delivery with only a fragrance line has no items key', () => {
    const r = armarEntrega({ ...base, devolucionPorLinea: { [SUAVIZANTE]: '1' } }, ctx)
    if (!('entrega' in r)) throw new Error(r.error)
    expect(r.entrega.devolucion).toEqual({ porRepartir: [{ productoPadreId: SUAVIZANTE, cantidad: 1 }] })
  })

  it('caps the line at what is left to return, not at one fragrance', () => {
    expect(armarEntrega({ ...base, devolucionPorLinea: { [SUAVIZANTE]: '5' } }, ctx)).toHaveProperty('entrega')
    expect(armarEntrega({ ...base, devolucionPorLinea: { [SUAVIZANTE]: '6' } }, ctx)).toEqual({ error: 'Se devuelve más de lo que se puede devolver de un producto.' })
  })

  it('ignores empty and zero lines, rejects negatives', () => {
    const r = armarEntrega({ ...base, devolucionPorLinea: { [SUAVIZANTE]: '0' } }, ctx)
    if (!('entrega' in r)) throw new Error(r.error)
    expect(r.entrega.devolucion).toBeUndefined()
    expect(armarEntrega({ ...base, devolucionPorLinea: { [SUAVIZANTE]: '-1' } }, ctx)).toEqual({ error: 'Revisá las cantidades devueltas.' })
  })

  it('without fragrance lines the body is exactly the old one: no porRepartir key at all', () => {
    const r = armarEntrega({ ...base, devolucion: { d1: '2' } }, { exigeFotoRemito: false, disponibles: { d1: 6 } })
    if (!('entrega' in r)) throw new Error(r.error)
    expect(r.entrega.devolucion).toEqual({ items: [{ ventaDetalleId: 'd1', cantidad: 2 }] })
    expect(JSON.stringify(r.entrega)).not.toContain('porRepartir')
  })

  it('the motivo travels in the observations when only a fragrance line comes back', () => {
    const r = armarEntrega({ ...base, motivoDevolucion: 'Vencido', devolucionPorLinea: { [SUAVIZANTE]: '1' } }, ctx)
    expect(r).toMatchObject({ entrega: { observaciones: 'Devolución: Vencido' } })
  })
})

describe('razonDevolucion con líneas por cantidad', () => {
  it('a fragrance line alone is enough to continue', () => {
    expect(razonDevolucion({}, { d1: 6 }, { [SUAVIZANTE]: '2' }, { [SUAVIZANTE]: 5 })).toBeNull()
    expect(razonDevolucionPaso(true, {}, { d1: 6 }, { [SUAVIZANTE]: '2' }, { [SUAVIZANTE]: 5 })).toBeNull()
  })

  it('nothing loaded still asks what comes back, and the cap is the line cap', () => {
    expect(razonDevolucion({}, { d1: 6 }, {}, { [SUAVIZANTE]: 5 })).toBe('Indicá qué devuelve')
    expect(razonDevolucion({}, { d1: 6 }, { [SUAVIZANTE]: '9' }, { [SUAVIZANTE]: 5 })).toBe('Se devuelve más de lo que se puede devolver de un producto.')
  })

  it('the old two-argument call behaves as before', () => {
    expect(razonDevolucion({ d1: '2' }, { d1: 6 })).toBeNull()
    expect(razonDevolucion({}, { d1: 6 })).toBe('Indicá qué devuelve')
  })
})

describe('el servidor rechaza una devolución por cantidad', () => {
  const rechazo = (mensaje: string, codigo: string) => new ApiError(400, mensaje, [], codigo as never)

  it.each([
    ['DevolucionPorCantidadInvalida', 'Una línea devuelta por cantidad no es una línea con fragancias de esta venta, o está repetida.'],
    ['DevolucionPorCantidadSuperaLoVendido', 'Vuelven más unidades de esa línea que las que quedan por devolver.'],
  ])('400 %s: the driver sees the server message', (codigo, mensaje) => {
    expect(clasificarFalloEntrega(rechazo(mensaje, codigo))).toEqual({ tipo: 'error', mensaje })
  })
})

describe('cola sin señal', () => {
  const USUARIO = 'u1'
  const ENTREGAR = '/api/v1/Logistica/hojas-ruta/h1/paradas/p1/entregar'

  beforeEach(() => {
    useAuthStore.setState({ user: { id: USUARIO } } as never)
    mockPost.mockReset()
    mockPost.mockResolvedValue({})
    for (const a of leerCola(USUARIO)) quitarDeCola(USUARIO, a.clave)
  })

  const encolar = (clave: string, devolucion: unknown) =>
    encolarAccion(USUARIO, {
      tipo: 'entrega', clave, hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Abel',
      cuerpo: { claveIdempotencia: clave, nombreReceptor: 'Marta', devolucion }, cobrado: 0, conDevolucion: true,
    } as DatosAccion, 1000)

  it('an entry queued by an older version (items only) replays with the very same body', async () => {
    const vieja = { items: [{ ventaDetalleId: 'd1', cantidad: 2 }] }
    encolar('k-vieja', vieja)
    expect(await enviarPendientesConsola(USUARIO)).toBe('completa')
    const [url, cuerpo] = mockPost.mock.calls[0]
    expect(url).toBe(ENTREGAR)
    expect(cuerpo).toMatchObject({ claveIdempotencia: 'k-vieja', devolucion: vieja })
    expect(JSON.stringify(cuerpo)).not.toContain('porRepartir')
  })

  it('an entry with porRepartir replays it untouched', async () => {
    const nueva = { porRepartir: [{ productoPadreId: SUAVIZANTE, cantidad: 3 }] }
    encolar('k-nueva', nueva)
    expect(await enviarPendientesConsola(USUARIO)).toBe('completa')
    expect(mockPost.mock.calls[0][1]).toMatchObject({ claveIdempotencia: 'k-nueva', devolucion: nueva })
  })
})
