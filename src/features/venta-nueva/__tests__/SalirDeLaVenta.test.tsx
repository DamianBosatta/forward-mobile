import React from 'react'
import { Alert, BackHandler } from 'react-native'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { puedeIrA, registrarAnfitrionDeAviso, type PedidoDeAviso } from '@/core/borradores/salidaConTrabajo'
import { cambiarEstado, encolarVenta } from '@/features/venta-sin-senal'
import { CLAVE_VENTA_EN_CURSO, VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { producto } from '../__testing__/producto'

// El atrás de Android y la flecha de la barra pasan por el hook real (S2): acá se prueba la regla de salida de la venta.
jest.unmock('@/core/hooks/useCambiosSinGuardar')
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: () => jest.fn(),
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
}))
const mockBack = jest.fn()
jest.mock('expo-router', () => ({
  router: { back: (...a: unknown[]) => mockBack(...a) },
  useRouter: () => ({ push: jest.fn(), back: (...a: unknown[]) => mockBack(...a), replace: jest.fn() }),
}))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false },
}))
const mockPost = jest.fn()
const mockGet = jest.fn()
const mockPut = jest.fn()
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a) },
}))
const mockBoton = (label: string, onPress: () => void) => {
  const { Pressable: P, Text: T } = require('react-native')
  return <P accessibilityRole="button" onPress={onPress}><T>{label}</T></P>
}
jest.mock('../components/ElegirClienteVenta', () => ({
  ElegirClienteVenta: ({ onElegir }: { onElegir: (c: object) => void }) =>
    mockBoton('Elegir Tarantino', () => onElegir({ id: 'c1', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })),
}))
jest.mock('../components/CatalogoVenta', () => ({
  CatalogoVenta: ({ onVerVenta }: { onVerVenta: () => void }) => (
    <>
      {mockBoton('Añadir pala', () => require('../hooks/useCarritoVenta').useCarritoVenta.getState().agregar(require('../__testing__/producto').producto()))}
      {mockBoton('Ver venta', onVerVenta)}
    </>
  ),
}))
jest.setTimeout(20_000)

const TODOS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }
const pala = producto({ precioVenta: 2600 })
const ventaGuardada = {
  venta: { id: 'b9', clienteId: 'c7', version: 4, estado: 1, tipoOperacion: 1, porcentajeDescuento: 0, metodoEntrega: 2, metodoEntregaNombre: 'RetiroEnLocal', fechaEntrega: null, cargoFleteAmount: 0, observaciones: '' },
  detalles: [{ id: 'i1', productoId: 'p1', productoNombre: 'Pala vieja', cantidad: 3, precioUnitario: 2496, porcentajeDescuentoItem: 0, stockDisponible: 0 }],
  bultos: [],
}
/** Cada borrador como lo tiene el servidor: lo cambian el PUT y lo que haga otro dispositivo, y el GET lo muestra. */
let enServidor: Record<string, { version: number; detalles: typeof ventaGuardada.detalles; cabecera?: object }>
const detalleDe = (id: string) => {
  const { version, detalles, cabecera } = enServidor[id]
  return { ...ventaGuardada, venta: { ...ventaGuardada.venta, ...cabecera, id, version }, detalles }
}
const socio = { id: 'c7', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel', razonSocial: 'Abel SRL' }

let oyentes: Array<() => boolean> = []
let alerta: jest.SpyInstance
const alTerminar = jest.fn()

function pantalla(props: React.ComponentProps<typeof VentaNuevaPantalla> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}><VentaNuevaPantalla alTerminar={alTerminar} {...props} /></QueryClientProvider>)
}
const retomada = () => pantalla({ abrir: { modo: 'retomar', ventaId: 'b9', tipo: 'Presupuesto' } })
/** El atrás de Android: manda el último oyente que lo atiende, como el sistema. */
const atrasDeAndroid = () => act(() => { [...oyentes].reverse().some((f) => f()) })
const flecha = () => userEvent.press(screen.getByRole('button', { name: 'Volver' }))
const titulos = () => alerta.mock.calls.map((c) => c[0])
const SALIR = '¿Querés guardar antes de salir?'
const botones = () => Object.fromEntries(alerta.mock.calls[0][2]!.map((b: { text: string }) => [b.text, b])) as Record<string, { onPress: () => void }>

/** Cliente elegido y en el catálogo (paso 2): el primer paso de una venta nueva con borrador. */
async function soloElCliente() {
  pantalla()
  await userEvent.press(screen.getByRole('button', { name: 'Elegir Tarantino' }))
  await userEvent.press(screen.getByRole('button', { name: /^Continuar a productos/ }))
  await screen.findByText('Paso 2 de 4')
}
async function alCarrito() {
  await soloElCliente()
  await userEvent.press(screen.getByRole('button', { name: 'Añadir pala' }))
  await userEvent.press(screen.getByRole('button', { name: 'Ver venta' }))
  await screen.findByText('Paso 3 de 4')
}

/** En el primer paso con un producto cargado: salir pregunta. */
async function conUnProducto() {
  await soloElCliente()
  await userEvent.press(screen.getByRole('button', { name: 'Añadir pala' }))
}
const seDescarto = (id: string) => mockPost.mock.calls.filter((c) => c[0] === `/api/v1/Ventas/${id}/descartar-borrador`).length

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  oyentes = []
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, f) => { const g = f as () => boolean; oyentes.push(g); return { remove: () => { oyentes = oyentes.filter((x) => x !== g) } } })
  alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  mockPost.mockReset().mockResolvedValue({ ventaId: 'b1', version: 7, message: 'Borrador creado.' })
  enServidor = { b1: { version: 7, detalles: [] }, b9: { version: 4, detalles: ventaGuardada.detalles }, 'nace-al-salir': { version: 1, detalles: [] } }
  mockPut.mockReset().mockImplementation((url: string, b: { version: number; items: { productoId: string; cantidad: number }[]; metodoEntrega: number; fechaEntrega?: string; cargoFlete?: number }) => {
    const id = url.split('/').pop()!
    if (b.version !== enServidor[id].version) return Promise.reject(new ApiError(409, 'El registro cambió.'))
    enServidor[id] = { version: b.version + 1, detalles: b.items.map((i) => ({ ...ventaGuardada.detalles[0], ...i })),
      cabecera: { metodoEntrega: b.metodoEntrega, metodoEntregaNombre: undefined, fechaEntrega: b.fechaEntrega, cargoFleteAmount: b.cargoFlete } }
    return Promise.resolve({ ventaId: id, version: b.version + 1, message: 'ok' })
  })
  mockGet.mockReset().mockImplementation((url: string) => {
    const venta = /^\/api\/v1\/Ventas\/([^/]+)$/.exec(url)?.[1]
    if (venta && enServidor[venta]) return Promise.resolve(detalleDe(venta))
    if (url === '/api/v1/socios-comerciales/c7') return Promise.resolve(socio)
    if (url.startsWith('/api/v1/Productos/catalogo-stock')) return Promise.resolve({ items: [pala], hasNextPage: false })
    return Promise.resolve(url.includes('dias-entrega') ? TODOS : url.includes('feriados') ? [] : undefined)
  })
  mockDims.mockReturnValue({ width: 360, height: 800, scale: 2, fontScale: 1 })
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
  useCarritoVenta.setState({ lineas: [] })
})
afterEach(() => jest.restoreAllMocks())

describe('salir de la venta: una sola regla para el atrás de Android y la flecha (S2)', () => {
  it('regla 1: en un paso posterior al primero, atrás va un paso atrás y no pregunta', async () => {
    await alCarrito()
    await userEvent.press(screen.getByRole('button', { name: 'Continuar a entrega' }))
    await screen.findByText('Paso 4 de 4')
    atrasDeAndroid()
    expect(await screen.findByText('Paso 3 de 4')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Continuar a entrega' }))
    await flecha()
    expect(await screen.findByText('Paso 3 de 4')).toBeTruthy()
    atrasDeAndroid()
    expect(await screen.findByText('Paso 2 de 4')).toBeTruthy()
    expect(titulos()).not.toContain(SALIR)
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 2: en el primer paso con productos, el atrás de Android pregunta una vez; la flecha también', async () => {
    await conUnProducto()
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    expect(mockBack).not.toHaveBeenCalled()
    alerta.mockClear()
    await flecha()
    await waitFor(() => expect(titulos()).toEqual([SALIR]))
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 2: sin datos (todavía sin cliente) sale sin preguntar', async () => {
    pantalla()
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
    expect(oyentes.map((f) => f()).some(Boolean)).toBe(false)
    expect(titulos()).toEqual([])
  })

  it('regla 3: un borrador guardado que se reabrió y no se tocó también pregunta al salir', async () => {
    retomada()
    await screen.findByText('Paso 3 de 4')
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    alerta.mockClear()
    await flecha()
    await waitFor(() => expect(titulos()).toEqual([SALIR]))
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 4: Descartar borra el borrador y todo lo cargado, y sale; reabrir parte vacío en el paso 1', async () => {
    await conUnProducto()
    await waitFor(() => expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeTruthy())
    atrasDeAndroid()
    await act(async () => { botones().Descartar.onPress() })
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeNull()
    expect(useCarritoVenta.getState().lineas).toEqual([])
    expect(alTerminar).toHaveBeenCalledTimes(1)
    // La pantalla queda montada en el cajón: sin cliente guardado en ella, vuelve al paso 1.
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
  })

  it('regla 4: lo guardado de antes no hace volver al cliente tras Descartar', async () => {
    guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId: 'b9', tipo: 'Presupuesto' })
    pantalla()
    await screen.findByText('Paso 3 de 4')
    atrasDeAndroid()
    await act(async () => { botones().Descartar.onPress() })
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeNull()
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/b9/descartar-borrador', expect.anything())
  })
})

describe('salir con el cliente y ningún producto: sin hoja y sin borrador en 0 (borradores en cero, S5)', () => {
  it.each([['el atrás de Android', async () => atrasDeAndroid()], ['la flecha', flecha]])('%s: sale sin preguntar y borra el borrador recién creado', async (_, salir) => {
    await soloElCliente()
    await waitFor(() => expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeTruthy())
    await salir()
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(titulos()).toEqual([])
    await waitFor(() => expect(seDescarto('b1')).toBe(1))
    expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeNull()
    expect(alTerminar).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
  })

  it('cambiar de sección desde el menú tampoco pregunta, y lo borra', async () => {
    await soloElCliente()
    await waitFor(() => expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeTruthy())
    let sale: boolean | undefined
    await act(async () => { sale = await puedeIrA('/(tabs)/clientes') })
    expect(sale).toBe(true)
    expect(titulos()).toEqual([])
    await waitFor(() => expect(seDescarto('b1')).toBe(1))
    expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeNull()
  })

  it('un borrador que nace después de salir también se borra', async () => {
    let nacer: (v: unknown) => void = () => undefined
    mockPost.mockImplementation((url: string) => (url === '/api/v1/Ventas/borradores' ? new Promise((r) => { nacer = r }) : Promise.resolve({})))
    await soloElCliente()
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/borradores', expect.anything()))
    atrasDeAndroid()
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(titulos()).toEqual([])
    await act(async () => { nacer({ ventaId: 'nace-al-salir', version: 1, message: 'ok' }) })
    await waitFor(() => expect(seDescarto('nace-al-salir')).toBe(1))
    expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeNull()
  })

  it('un borrador retomado que quedó sin productos (también un Presupuesto) se borra al salir', async () => {
    guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId: 'b9', tipo: 'Presupuesto' })
    pantalla()
    await screen.findByText('Paso 3 de 4')
    act(() => useCarritoVenta.setState({ lineas: [] }))
    atrasDeAndroid()
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(titulos()).toEqual([])
    await waitFor(() => expect(seDescarto('b9')).toBe(1))
    expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeNull()
  })

  describe('antes de borrarlo se relee: solo se borra el que está en cero y es el que este teléfono conoce (S7)', () => {
    const asentar = () => act(async () => { await new Promise((r) => setTimeout(r, 80)) })
    const releidas = (id: string) => mockGet.mock.calls.filter((c) => c[0] === `/api/v1/Ventas/${id}`).length
    async function elegidoYReleible() {
      await soloElCliente()
      await waitFor(() => expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeTruthy())
      await asentar()
      mockGet.mockClear()
    }
    async function salir() {
      atrasDeAndroid()
      await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
      expect(titulos()).toEqual([])
      await asentar()
    }

    it('otro dispositivo le puso productos: se sale igual y el borrador queda', async () => {
      await elegidoYReleible()
      enServidor.b1 = { version: 12, detalles: ventaGuardada.detalles }
      await salir()
      expect(releidas('b1')).toBe(1)
      expect(seDescarto('b1')).toBe(0)
    })

    it('el autoguardado chocó con un cambio de otro lado (409) y el carrito volvió a cero: el borrador queda', async () => {
      await elegidoYReleible()
      enServidor.b1 = { version: 12, detalles: ventaGuardada.detalles }
      await userEvent.press(screen.getByRole('button', { name: 'Añadir pala' }))
      await waitFor(() => expect(mockPut).toHaveBeenCalled(), { timeout: 3000 })
      await asentar()
      act(() => useCarritoVenta.setState({ lineas: [] }))
      // Aunque el otro lado lo haya vaciado después: este teléfono ya sabe que no es el suyo.
      enServidor.b1 = { version: 13, detalles: [] }
      await salir()
      expect(seDescarto('b1')).toBe(0)
    })

    it('sigue en cero pero cambió (otra versión): queda', async () => {
      await elegidoYReleible()
      enServidor.b1 = { version: 12, detalles: [] }
      await salir()
      expect(seDescarto('b1')).toBe(0)
    })

    it.each([
      ['no hay señal', () => Promise.reject(new TypeError('Network request failed'))],
      ['el servidor falla', () => Promise.reject(new ApiError(500, 'x'))],
      ['la respuesta no tiene la forma esperada', () => Promise.resolve({ venta: { version: 7 } })],
      ['la respuesta viene vacía', () => Promise.resolve(undefined)],
    ])('no se pudo releer porque %s: queda y nadie se entera', async (_, responde) => {
      await elegidoYReleible()
      mockGet.mockImplementation(responde)
      await salir()
      expect(releidas('b1')).toBeGreaterThan(0)
      expect(seDescarto('b1')).toBe(0)
    })

    it('la relectura que nunca contesta no demora la salida', async () => {
      await elegidoYReleible()
      mockGet.mockImplementation(() => new Promise(() => undefined))
      await salir()
      expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
      expect(seDescarto('b1')).toBe(0)
    })

    it('mientras se relee, otra venta lo retoma: queda', async () => {
      await elegidoYReleible()
      let contestar: (v: unknown) => void = () => undefined
      mockGet.mockImplementation(() => new Promise((r) => { contestar = r }))
      await salir()
      guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId: 'b1', tipo: 'Pedido' })
      await act(async () => { contestar(detalleDe('b1')) })
      await asentar()
      expect(seDescarto('b1')).toBe(0)
    })

    it('se agregó y se sacó un producto con el autoguardado todavía en vuelo: al terminar, se borra', async () => {
      await elegidoYReleible()
      const guardar = mockPut.getMockImplementation()!
      let soltar: () => void = () => undefined
      mockPut.mockImplementationOnce((u: string, b: object) => new Promise((r) => { soltar = () => r(guardar(u, b)) }))
      await userEvent.press(screen.getByRole('button', { name: 'Añadir pala' }))
      await waitFor(() => expect(mockPut).toHaveBeenCalled(), { timeout: 3000 })
      act(() => useCarritoVenta.setState({ lineas: [] }))
      await salir()
      expect(seDescarto('b1')).toBe(0)
      await act(async () => { soltar() })
      await waitFor(() => expect(seDescarto('b1')).toBe(1))
      expect(enServidor.b1.detalles).toEqual([])
    })

    it('el que nace después de salir y vuelve con productos (la fila ya existía): queda', async () => {
      let nacer: (v: unknown) => void = () => undefined
      mockPost.mockImplementation((url: string) => (url === '/api/v1/Ventas/borradores' ? new Promise((r) => { nacer = r }) : Promise.resolve({})))
      await soloElCliente()
      await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/borradores', expect.anything()))
      await salir()
      enServidor['ya-existia'] = { version: 5, detalles: ventaGuardada.detalles }
      await act(async () => { nacer({ ventaId: 'ya-existia', version: 5, message: 'ok' }) })
      await asentar()
      expect(seDescarto('ya-existia')).toBe(0)
    })
  })

  it('S8: si el borrador es de una venta de la cola, sale sin preguntar y no lo borra', async () => {
    guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId: 'b9', tipo: 'Pedido' })
    const alta = {
      clienteId: 'c7', depositoId: 'd1', tipoOperacion: 2 as const, metodoEntrega: 1 as const, entregaInmediata: false, descuentoGeneral: 0,
      items: [{ productoId: 'p1', cantidad: 1, descuentoPorcentaje: 0 }], claveIdempotencia: 'k-cola',
    }
    encolarVenta('u1', { alta, cliente: {}, visto: { total: 100, precios: { p1: 100 } } })
    cambiarEstado('u1', 'k-cola', { tipo: 'esperando', fase: { paso: 'borradorCreado', ventaId: 'b9', version: 1, totalServidor: null }, intentos: 0 })
    pantalla()
    await screen.findByText('Paso 3 de 4')
    act(() => useCarritoVenta.setState({ lineas: [] }))
    atrasDeAndroid()
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(titulos()).toEqual([])
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    expect(seDescarto('b9')).toBe(0)
  })

  it('duplicar una venta cuyos productos todavía no entraron sigue preguntando', async () => {
    mockPost.mockImplementation(() => new Promise(() => undefined))
    pantalla({ abrir: { modo: 'duplicar', ventaId: 'b9' } })
    await screen.findByText('Paso 3 de 4')
    expect(useCarritoVenta.getState().lineas).toEqual([])
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    expect(mockBack).not.toHaveBeenCalled()
  })
})

describe('el resumen que muestra el aviso de salida de la venta', () => {
  it('lleva el tipo, la dirección del cliente, los productos, el total estimado y desde dónde se retoma', async () => {
    let pedido: PedidoDeAviso | undefined
    const soltar = registrarAnfitrionDeAviso((p) => { pedido = p })
    try {
      await alCarrito()
      atrasDeAndroid()
      await screen.findByText('Paso 2 de 4')
      atrasDeAndroid()
      expect(pedido?.acciones.resumen?.()).toEqual({ etiqueta: 'Venta · Pedido', principal: 'Tarantino 1898', detalle: '1 producto', monto: 2496, retomaEn: 'Ventas' })
    } finally { soltar() }
  })
})
