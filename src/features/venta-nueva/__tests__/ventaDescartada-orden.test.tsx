// El orden en que llegan las cosas cuando un borrador se descarta (S4, S5 y S6). Lo básico está en VentaDescartada.test.tsx.
import React from 'react'
import { Alert } from 'react-native'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { puedeIrA } from '@/core/borradores/salidaConTrabajo'
import { ListaBorradores } from '@/features/ventas/components/ListaBorradores'
import type { BorradorVenta } from '@/libs/api-client/ventas'
import { CLAVE_VENTA_EN_CURSO, VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { leerCarritoSinBorrador } from '../hooks/useBorradorVenta'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { producto } from '../__testing__/producto'
import NuevaVentaRoute from '../../../../app/(tabs)/ventas/nueva'

// Un borrador descartado (desde la lista, desde otro lado o por la limpieza de 48 h) no vuelve como «venta en curso», y lo
// cargado en pantalla no se pierde con él (S4, S5 y S6).
jest.unmock('@/core/hooks/useCambiosSinGuardar')
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: () => jest.fn(),
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
  useIsFocused: () => true,
}))
let mockParams: Record<string, string> = {}
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), setParams: jest.fn(), replace: (...a: unknown[]) => mockReplace(...a) }),
  useLocalSearchParams: () => mockParams,
  useRoute: () => ({ params: mockParams }),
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
jest.setTimeout(30_000)

const TODOS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }
const DESCARTADO = 'Este borrador fue descartado y ya no se puede usar. Empezá una venta nueva.'
const AVISO_ANTERIOR = 'El borrador anterior se descartó. Empezá una venta nueva.'
const AVISO_REEMPLAZO = 'El borrador anterior se cerró: se descartó o ya es una venta. Lo cargado se guardó en uno nuevo. Fijate en Ventas antes de confirmarlo.'
const OTRO_LADO = /se cambió desde otro lado/
const SIN_GUARDAR = /La venta se puede seguir armando, pero no se guarda sola/
const ESPERA = { timeout: 5000 }

interface EnServidor { version: number; items: { productoId: string; cantidad: number }[]; descartado?: boolean }
/** Los borradores como los tiene el servidor nuevo: a uno descartado se lo lee (`activo` en false), pero no se lo puede usar. */
let servidor: Record<string, EnServidor>
let nacidos: number
const clave = (url: string) => url.split('/')[4].toLowerCase()
const rechazar = () => Promise.reject(new ApiError(409, DESCARTADO, undefined, 'VentaBorradorDescartado'))
const detalleDe = (id: string) => ({
  venta: { id, clienteId: 'c7', version: servidor[id].version, estado: 1, tipoOperacion: 1, porcentajeDescuento: 0, metodoEntrega: 2, metodoEntregaNombre: 'RetiroEnLocal', fechaEntrega: null, cargoFleteAmount: 0, observaciones: '', activo: !servidor[id].descartado },
  detalles: servidor[id].items.map((i) => ({ id: `d-${i.productoId}`, productoNombre: 'Pala', precioUnitario: 2496, porcentajeDescuentoItem: 0, stockDisponible: 100, ...i })),
  bultos: [],
})
const responderPost = (url: string): Promise<unknown> => {
  if (url === '/api/v1/Ventas/borradores') {
    nacidos += 1
    servidor[`n${nacidos}`] = { version: 1, items: [] }
    return Promise.resolve({ ventaId: `n${nacidos}`, version: 1, message: 'Borrador creado.' })
  }
  if (url.endsWith('/descartar-borrador')) {
    servidor[clave(url)].descartado = true
    return Promise.resolve(true)
  }
  if (url.endsWith('/guardar-presupuesto')) {
    return servidor[clave(url)].descartado ? rechazar() : Promise.resolve({ ventaId: clave(url), version: 9, message: 'Presupuesto guardado.' })
  }
  return Promise.resolve(undefined)
}
const responderPut = (url: string, b: { version: number; items: EnServidor['items'] }): Promise<unknown> => {
  const v = servidor[clave(url)]
  if (v.descartado) return rechazar()
  if (b.version !== v.version) return Promise.reject(new ApiError(409, 'El registro cambió.'))
  servidor[clave(url)] = { version: v.version + 1, items: b.items.map(({ productoId, cantidad }) => ({ productoId, cantidad })) }
  return Promise.resolve({ ventaId: clave(url), version: v.version + 1, message: 'ok' })
}

const enLaLista = { id: 'B9', version: 4, clienteId: 'c7', clienteNombre: 'Abel', clienteDireccion: 'Tarantino 1898', depositoId: 'd', fechaModificacion: new Date().toISOString(), cantidadLineas: 1, totalAmount: 100, totalCurrency: 'ARS', tipoOperacion: 'Pedido' } as unknown as BorradorVenta

/** «Nueva venta» (montada, como en el menú lateral) y, si se pide, la lista de Borradores al lado. */
function pantalla(props: React.ComponentProps<typeof VentaNuevaPantalla> = {}, conLista = false) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <VentaNuevaPantalla {...props} />
      {conLista ? <ListaBorradores borradores={[enLaLista]} cargando={false} error={false} onSeguir={jest.fn()} /> : null}
    </QueryClientProvider>,
  )
}
const enCurso = (ventaId = 'b9', tipo = 'Pedido') => guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId, tipo })
const puntero = () => leerBorrador<{ ventaId: string }>(CLAVE_VENTA_EN_CURSO)?.valor.ventaId
const tocar = (name: string | RegExp) => userEvent.press(screen.getByRole('button', { name }))
const pasa = (ms: number) => act(() => new Promise<void>((r) => { setTimeout(r, ms) }))
const creados = () => mockPost.mock.calls.filter(([u]) => u === '/api/v1/Ventas/borradores')
const guardadosEn = (id: string) => mockPut.mock.calls.filter(([u]) => u === `/api/v1/Ventas/${id}`)
const vacia = () => screen.findByRole('button', { name: 'Elegir Tarantino' }, ESPERA)
const retomada = () => screen.findByText('Paso 3 de 4', undefined, ESPERA)
async function sumarPala() {
  await tocar('Agregar productos')
  await tocar('Añadir pala')
}
/** El vendedor elige que sí en la confirmación que salga. */
const siempre = (boton: string) => jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botones) => { void botones?.find((x) => x.text === boton)?.onPress?.() })

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  nacidos = 0
  servidor = { b9: { version: 4, items: [{ productoId: 'p1', cantidad: 3 }] }, vacio: { version: 1, items: [] } }
  mockPost.mockReset().mockImplementation(responderPost)
  mockPut.mockReset().mockImplementation(responderPut)
  mockGet.mockReset().mockImplementation((url: string) => {
    const venta = /^\/api\/v1\/Ventas\/([^/]+)$/.exec(url)?.[1]
    if (venta && servidor[venta]) return Promise.resolve(detalleDe(venta))
    if (url.startsWith('/api/v1/socios-comerciales/c')) return Promise.resolve({ id: url.split('/').pop(), direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })
    if (url.startsWith('/api/v1/Productos/catalogo-stock')) return Promise.resolve({ items: [producto({ real: 100, disponible: 100 })], hasNextPage: false })
    return Promise.resolve(url.includes('dias-entrega') ? TODOS : url.includes('feriados') ? [] : undefined)
  })
  mockDims.mockReturnValue({ width: 360, height: 800, scale: 2, fontScale: 1 })
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
  useCarritoVenta.setState({ lineas: [] })
})
afterEach(() => jest.restoreAllMocks())

const vivos = () => Object.entries(servidor).filter(([id, v]) => id.startsWith('n') && !v.descartado).map(([id]) => id)
const altas = () => mockPost.mock.calls.filter(([u]) => u === '/api/v1/Ventas')
const cantidad = () => useCarritoVenta.getState().lineas.map((l) => l.cantidad)
const red = () => Promise.reject(new TypeError('Network request failed'))
/** Una respuesta que queda en el aire hasta soltarla. */
function retenida<T>() {
  let soltar!: () => void
  const espera = new Promise<void>((r) => { soltar = r })
  return { hasta: (f: () => Promise<T>) => espera.then(f), soltar: () => act(async () => { soltar(); await new Promise((r) => setTimeout(r, 20)) }) }
}

describe('S4 · descartar en la lista', () => {
  it('a) el PUT que salió antes del descarte y rebota DESPUÉS de que terminó no crea otro', async () => {
    enCurso(); siempre('Descartar')
    const put = retenida()
    pantalla({ activa: false }, true)
    await retomada()
    mockPut.mockImplementation((u: string, b: never) => put.hasta(() => responderPut(u, b)))
    await sumarPala()
    await waitFor(() => expect(guardadosEn('b9')).toHaveLength(1), ESPERA)
    await tocar('Descartar')
    expect(await vacia()).toBeTruthy()
    await put.soltar()
    await pasa(1200)
    expect(creados()).toHaveLength(0)
    expect(puntero()).toBeUndefined()
    expect(screen.queryByText(AVISO_REEMPLAZO)).toBeNull()
  })

  it('b) con el guardado fallado por red y su reintento programado, tampoco', async () => {
    enCurso(); siempre('Descartar')
    pantalla({ activa: false }, true)
    await retomada()
    mockPut.mockImplementation(red)
    await sumarPala()
    await waitFor(() => expect(guardadosEn('b9')).toHaveLength(1), ESPERA)
    await tocar('Descartar')
    expect(await vacia()).toBeTruthy()
    mockPut.mockImplementation(responderPut)
    await pasa(2600)
    expect(guardadosEn('b9')).toHaveLength(1)
    expect(creados()).toHaveLength(0)
    expect(puntero()).toBeUndefined()
  })

  it('c) si el descarte falla, la venta sigue como estaba y se sigue guardando en el mismo', async () => {
    enCurso(); siempre('Descartar')
    pantalla({ activa: false }, true)
    await retomada()
    mockPost.mockImplementation((u: string) => (u.endsWith('/descartar-borrador') ? red() : responderPost(u)))
    await tocar('Descartar')
    await pasa(100)
    expect(puntero()).toBe('b9')
    expect(cantidad()).toEqual([3])
    await sumarPala()
    await waitFor(() => expect(servidor.b9.items).toEqual([{ productoId: 'p1', cantidad: 4 }]), ESPERA)
    expect(creados()).toHaveLength(0)
  })

  it('d) con OTRO borrador en pantalla y un cambio pendiente, ese cambio se guarda en el suyo', async () => {
    servidor.b5 = { version: 2, items: [{ productoId: 'p1', cantidad: 2 }] }
    enCurso('b5'); siempre('Descartar')
    pantalla({ activa: false }, true)
    await retomada()
    await sumarPala()
    await tocar('Descartar')
    await waitFor(() => expect(servidor.b9.descartado).toBe(true))
    await waitFor(() => expect(servidor.b5.items).toEqual([{ productoId: 'p1', cantidad: 3 }]), ESPERA)
    expect(puntero()).toBe('b5')
    expect(cantidad()).toEqual([3])
    expect(creados()).toHaveLength(0)
  })

  it('e) el puntero de otro usuario del teléfono no se toca', async () => {
    useAuthStore.setState({ user: { id: 'u2', roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
    enCurso('b9')
    useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
    enCurso('vacio'); siempre('Descartar')
    pantalla({ activa: false }, true)
    await tocar('Descartar')
    await waitFor(() => expect(servidor.b9.descartado).toBe(true))
    await pasa(50)
    expect(puntero()).toBe('vacio')
    useAuthStore.setState({ user: { id: 'u2', roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
    expect(puntero()).toBe('b9')
  })

  it('f) descartado mientras la pantalla todavía lo está trayendo: queda vacía y la respuesta tardía no la llena', async () => {
    enCurso(); siempre('Descartar')
    const get = retenida()
    const normal = mockGet.getMockImplementation()!
    mockGet.mockImplementation((u: string) => (u === '/api/v1/Ventas/b9' ? get.hasta(() => Promise.resolve({ ...detalleDe('b9'), venta: { ...detalleDe('b9').venta, activo: true } })) : normal(u)))
    pantalla({ activa: false }, true)
    await screen.findByText('Retomar borrador')
    await tocar('Descartar')
    expect(await vacia()).toBeTruthy()
    await get.soltar()
    await pasa(100)
    expect(cantidad()).toEqual([])
    expect(puntero()).toBeUndefined()
    expect(screen.getByRole('button', { name: 'Elegir Tarantino' })).toBeTruthy()
  })
})

describe('S5 · retomar', () => {
  it('g) irse de la pantalla antes de que responda no deja aviso ni crea nada', async () => {
    servidor.b9.descartado = true
    enCurso()
    const get = retenida()
    const normal = mockGet.getMockImplementation()!
    mockGet.mockImplementation((u: string) => (u === '/api/v1/Ventas/b9' ? get.hasta(() => normal(u)) : normal(u)))
    const { unmount } = pantalla()
    await screen.findByText('Retomar borrador')
    unmount()
    await get.soltar()
    expect(creados()).toHaveLength(0)
    pantalla()
    expect(await vacia()).toBeTruthy()
    expect(cantidad()).toEqual([])
    expect(puntero()).toBeUndefined()
  })

  it.each(['duplicar', 'editar'] as const)('h) %s una venta anulada (activo=false) se abre como hoy', async (modo) => {
    servidor.anulada = { version: 7, items: [{ productoId: 'p1', cantidad: 6 }], descartado: true }
    pantalla({ abrir: { modo, ventaId: 'anulada', tipo: 'Pedido' } as never })
    await waitFor(() => expect(cantidad()).toEqual([6]), ESPERA)
    expect(screen.queryByText(DESCARTADO)).toBeNull()
    expect(screen.queryByText(AVISO_ANTERIOR)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Elegir Tarantino' })).toBeNull()
    if (modo === 'duplicar') await waitFor(() => expect(servidor.n1?.items).toEqual([{ productoId: 'p1', cantidad: 6 }]), ESPERA)
    expect(guardadosEn('anulada')).toHaveLength(0)
  })
})

describe('S6 · descartado en otro lado con la venta en pantalla', () => {
  it('i) cambios en cola mientras nace el reemplazo: un solo borrador, con lo último, y nada más al viejo', async () => {
    enCurso(); pantalla(); await retomada()
    servidor.b9.descartado = true
    const alta = retenida<unknown>()
    mockPost.mockImplementation((u: string) => (u === '/api/v1/Ventas/borradores' ? alta.hasta(() => responderPost(u)) : responderPost(u)))
    await sumarPala()
    await waitFor(() => expect(creados()).toHaveLength(1), ESPERA)
    await tocar('Añadir pala'); await pasa(900)
    await tocar('Añadir pala'); await pasa(900)
    await alta.soltar()
    await waitFor(() => expect(servidor.n1?.items).toEqual([{ productoId: 'p1', cantidad: 6 }]), ESPERA)
    await pasa(1200)
    expect(creados()).toHaveLength(1)
    expect(vivos()).toEqual(['n1'])
    expect(guardadosEn('b9')).toHaveLength(1)
    expect(puntero()).toBe('n1')
  })

  it('j) todo lo que se iba a guardar en el viejo llega igual al nuevo (cabecera, descuentos, dirección, pago, notas)', async () => {
    const normal = mockGet.getMockImplementation()!
    mockGet.mockImplementation((u: string) => {
      if (u !== '/api/v1/Ventas/b9') return normal(u)
      const d = detalleDe('b9')
      return Promise.resolve({ ...d, venta: { ...d.venta, porcentajeDescuento: 5, observaciones: 'Tocar timbre', direccionEntregaId: 'dir2', condicionPago: 2, cargoFleteAmount: 150, metodoEntrega: 1, metodoEntregaNombre: 'EnvioADomicilio' }, detalles: d.detalles.map((x) => ({ ...x, porcentajeDescuentoItem: 7 })) })
    })
    enCurso(); pantalla(); await retomada()
    servidor.b9.descartado = true
    await sumarPala()
    await waitFor(() => expect(guardadosEn('n1')).toHaveLength(1), ESPERA)
    const { version: _v, id: _i, claveIdempotencia: claveVieja, ...viejo } = guardadosEn('b9')[0][1]
    const { version: _w, id: _j, claveIdempotencia: claveNueva, ...nuevo } = guardadosEn('n1')[0][1]
    expect(nuevo).toEqual(viejo)
    expect(claveNueva).not.toBe(claveVieja)
    expect(JSON.stringify(nuevo)).toContain('Tocar timbre')
    expect(nuevo.items).toEqual([expect.objectContaining({ cantidad: 4, descuentoPorcentaje: 7 })])
  })

  it('k) confirmar un presupuesto con un cambio recién hecho: un solo borrador y el presupuesto lleva lo último', async () => {
    enCurso('b9', 'Presupuesto'); pantalla(); await retomada()
    servidor.b9.descartado = true
    await sumarPala()
    await tocar('Ver venta')
    await tocar('Continuar a entrega')
    await tocar('Confirmar venta')
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ id: 'n1' }) })), ESPERA)
    await pasa(1200)
    expect(creados()).toHaveLength(1)
    expect(servidor.n1.items).toEqual([{ productoId: 'p1', cantidad: 4 }])
    // Ya guardado no se le manda nada más: el carrito se vació y ese guardado lo dejaría en cero.
    expect(guardadosEn('n1')).toHaveLength(1)
    expect(altas()).toHaveLength(0)
  })

  it('l) confirmar un presupuesto mientras el reemplazo del autoguardado está naciendo: uno solo', async () => {
    enCurso('b9', 'Presupuesto'); pantalla(); await retomada()
    servidor.b9.descartado = true
    const alta = retenida<unknown>()
    nacidos = 50
    mockPost.mockImplementation((u: string) => (u === '/api/v1/Ventas/borradores' ? alta.hasta(() => responderPost(u))
      : u === '/api/v1/Ventas' ? Promise.resolve({ ventaId: 'v1', version: 1, estado: 1, message: 'Presupuesto creado.' }) : responderPost(u)))
    await sumarPala()
    await tocar('Ver venta')
    await tocar('Continuar a entrega')
    await waitFor(() => expect(creados()).toHaveLength(1), ESPERA)
    await tocar('Confirmar venta')
    await pasa(50)
    await alta.soltar()
    await waitFor(() => expect(mockReplace).toHaveBeenCalled(), ESPERA)
    await pasa(1200)
    // O se guarda el del reemplazo, o se da de alta el presupuesto y el que nació tarde se descarta: nunca quedan los dos.
    const guardados = mockPost.mock.calls.filter(([u]) => /guardar-presupuesto$/.test(u as string)).map(([u]) => clave(u as string))
    expect(altas().length + guardados.filter((g) => g !== 'b9').length).toBe(1)
    expect(vivos().filter((v) => !guardados.includes(v))).toEqual([])
  })

  it('m) confirmar un pedido con el borrador descartado y un cambio pendiente: una venta y ningún borrador vivo', async () => {
    nacidos = 20
    // Uno propio: el vendido queda marcado mientras la app esté abierta, y los tests de abajo siguen con `b9`.
    servidor.bm = servidor.b9
    enCurso('bm'); pantalla(); await retomada()
    servidor.bm.descartado = true
    mockPost.mockImplementation((u: string) => (u === '/api/v1/Ventas' ? Promise.resolve({ ventaId: 'v1', version: 1, estado: 2, message: 'Pedido creado.' }) : responderPost(u)))
    await sumarPala()
    await tocar('Ver venta')
    await tocar('Continuar a entrega')
    await tocar('Confirmar venta')
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ id: 'v1' }) })), ESPERA)
    await pasa(1500)
    expect(altas()).toHaveLength(1)
    expect(altas()[0][1]).toEqual(expect.objectContaining({ items: [expect.objectContaining({ cantidad: 4 })] }))
    expect(vivos()).toEqual([])
    expect(puntero()).toBeUndefined()
  })

  it('n) confirmar un pedido con el reemplazo en el aire: el que nace tarde se descarta', async () => {
    nacidos = 30
    enCurso(); pantalla(); await retomada()
    servidor.b9.descartado = true
    const alta = retenida<unknown>()
    mockPost.mockImplementation((u: string) => (u === '/api/v1/Ventas' ? Promise.resolve({ ventaId: 'v1', version: 1, estado: 2, message: 'Pedido creado.' })
      : u === '/api/v1/Ventas/borradores' ? alta.hasta(() => responderPost(u)) : responderPost(u)))
    await sumarPala()
    await tocar('Ver venta')
    await tocar('Continuar a entrega')
    await waitFor(() => expect(creados()).toHaveLength(1), ESPERA)
    await tocar('Confirmar venta')
    await waitFor(() => expect(mockReplace).toHaveBeenCalled(), ESPERA)
    await alta.soltar()
    await pasa(1500)
    expect(altas()).toHaveLength(1)
    expect(vivos()).toEqual([])
    expect(puntero()).toBeUndefined()
  })

  it('o) el nuevo también rebota como descartado: no hay cadena y lo cargado sigue', async () => {
    nacidos = 40
    enCurso(); pantalla(); await retomada()
    servidor.b9.descartado = true
    mockPut.mockImplementation(() => rechazar())
    await sumarPala()
    expect(await screen.findByText(/no se guarda sola/, undefined, ESPERA)).toBeTruthy()
    await tocar('Añadir pala')
    await pasa(2600)
    expect(creados()).toHaveLength(1)
    expect(cantidad()).toEqual([5])
  })

  it.each([['red', () => red()], ['400', () => Promise.reject(new ApiError(400, 'No'))], ['403', () => Promise.reject(new ApiError(403, 'Prohibido'))]] as const)('p) la creación falla (%s): nada se pierde y confirmar el pedido sale', async (_n, fallo) => {
    enCurso(); pantalla(); await retomada()
    servidor.b9.descartado = true
    mockPost.mockImplementation((u: string) => (u === '/api/v1/Ventas/borradores' ? fallo()
      : u === '/api/v1/Ventas' ? Promise.resolve({ ventaId: 'v1', version: 1, estado: 2, message: 'Pedido creado.' }) : responderPost(u)))
    await sumarPala()
    expect(await screen.findByText(/no se guarda sola/, undefined, ESPERA)).toBeTruthy()
    await pasa(2500)
    expect(creados()).toHaveLength(1)
    expect(cantidad()).toEqual([4])
    await tocar('Ver venta')
    await tocar('Continuar a entrega')
    await tocar('Confirmar venta')
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ id: 'v1' }) })), ESPERA)
    expect(altas()).toHaveLength(1)
  })

  it('q) servidor de hoy: acepta guardar en el descartado -> ni aviso ni borrador nuevo', async () => {
    enCurso(); pantalla(); await retomada()
    await sumarPala()
    await waitFor(() => expect(servidor.b9.items).toEqual([{ productoId: 'p1', cantidad: 4 }]), ESPERA)
    expect(creados()).toHaveLength(0)
    expect(screen.queryByText(AVISO_REEMPLAZO)).toBeNull()
  })

  it('r) servidor de hoy: 409 sin código -> conflicto de siempre, sin crear otro', async () => {
    enCurso(); pantalla(); await retomada()
    mockPut.mockImplementation(() => Promise.reject(new ApiError(409, 'El registro cambió.', undefined, 'Concurrencia')))
    await sumarPala()
    expect(await screen.findByText(OTRO_LADO, undefined, ESPERA)).toBeTruthy()
    expect(creados()).toHaveLength(0)
    expect(puntero()).toBe('b9')
  })
})

describe('S6 · descartar la propia venta con un guardado pendiente (el caso que rompe la web)', () => {
  const salirDescartando = () => act(async () => { await puedeIrA('/(tabs)/ventas') })

  it('s) con un cambio de menos de 800 ms', async () => {
    enCurso(); siempre('Descartar'); pantalla(); await retomada()
    await sumarPala()
    await salirDescartando()
    await pasa(1500)
    expect(servidor.b9.descartado).toBe(true)
    expect(creados()).toHaveLength(0)
    expect(puntero()).toBeUndefined()
  })

  it('t) con el PUT lento en el aire y otro cambio en cola', async () => {
    enCurso(); siempre('Descartar'); pantalla(); await retomada()
    const put = retenida()
    mockPut.mockImplementation((u: string, b: never) => put.hasta(() => responderPut(u, b)))
    await sumarPala()
    await waitFor(() => expect(guardadosEn('b9')).toHaveLength(1), ESPERA)
    await tocar('Añadir pala')
    await pasa(900)
    const salida = salirDescartando()
    await pasa(50)
    await put.soltar()
    await salida
    await pasa(1500)
    expect(servidor.b9.descartado).toBe(true)
    expect(creados()).toHaveLength(0)
    expect(puntero()).toBeUndefined()
  })

  it('u) con el último guardado fallado por red (reintento programado)', async () => {
    enCurso(); siempre('Descartar'); pantalla(); await retomada()
    mockPut.mockImplementation(red)
    await sumarPala()
    await waitFor(() => expect(guardadosEn('b9')).toHaveLength(1), ESPERA)
    mockPut.mockImplementation(responderPut)
    await salirDescartando()
    await pasa(2600)
    expect(servidor.b9.descartado).toBe(true)
    expect(creados()).toHaveLength(0)
    expect(puntero()).toBeUndefined()
  })
})

describe('S4 · volver a pedir lo mismo después de descartar en la lista (ruta real, mismos parámetros)', () => {
  const ruta = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    // La misma pantalla de la ruta (`nueva` es singular en su Stack): la clave sale solo de los parámetros.
    return (n: number) => <QueryClientProvider client={qc}><NuevaVentaRoute key="ruta" {...({ n } as object)} /><ListaBorradores borradores={[{ ...enLaLista, id: 'n1' } as BorradorVenta]} cargando={false} error={false} onSeguir={jest.fn()} /></QueryClientProvider>
  }
  it.each([['Vender a este cliente', { clienteId: 'c7' }], ['Armar igual', { duplicar: 'v9' }]])('v) «%s»: la segunda vez abre lo pedido, no una venta vacía', async (_n, params) => {
    servidor.v9 = { version: 3, items: [{ productoId: 'p1', cantidad: 6 }] }
    mockParams = params as never
    siempre('Descartar')
    const ver = ruta()
    const { rerender } = render(ver(1))
    await waitFor(() => expect(servidor.n1).toBeTruthy(), ESPERA)
    await screen.findByText(/^Paso [23] de 4$/, undefined, ESPERA)
    await pasa(1000)
    await tocar('Descartar')
    expect(await vacia()).toBeTruthy()
    mockParams = { ...params } as never
    rerender(ver(2))
    await pasa(1500)
    expect(screen.queryByRole('button', { name: 'Elegir Tarantino' })).toBeNull()
    expect(creados()).toHaveLength(2)
  })

  it('w) volver a la pantalla sin pedir nada nuevo no recrea la venta descartada', async () => {
    mockParams = { clienteId: 'c7' }
    siempre('Descartar')
    const ver = ruta()
    const { rerender } = render(ver(1))
    await waitFor(() => expect(servidor.n1).toBeTruthy(), ESPERA)
    await screen.findByText(/^Paso [23] de 4$/, undefined, ESPERA)
    await pasa(1000)
    await tocar('Descartar')
    expect(await vacia()).toBeTruthy()
    rerender(ver(2))
    await pasa(1500)
    expect(screen.getByRole('button', { name: 'Elegir Tarantino' })).toBeTruthy()
    expect(creados()).toHaveLength(1)
  })
})
