import React from 'react'
import { Alert } from 'react-native'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { guardarBorrador } from '@/core/borradores/almacen'
import { leerCola } from '@/features/venta-sin-senal'
import { CLAVE_VENTA_EN_CURSO, VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { leerCarritoSinBorrador } from '../hooks/useBorradorVenta'
import { tomarMensajeDeVenta } from '../lib/mensajeDeGuardada'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { producto } from '../__testing__/producto'

/**
 * S2 (auditoría 12): el alta lleva su borrador y el servidor lo cierra al grabarla; un borrador nunca se vende dos veces.
 * El mismo armado que `claveDeVentaEnDisco.test.tsx`: la app entera, con un servidor que recuerda los borradores.
 */
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: (...a: unknown[]) => mockReplace(...a) }),
}))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false },
}))
const mockPost = jest.fn()
const mockGet = jest.fn()
const mockPut = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a) },
}))
const mockBoton = (label: string, onPress: () => void) => {
  const { Pressable: P, Text: T } = require('react-native')
  return <P accessibilityRole="button" onPress={onPress}><T>{label}</T></P>
}
jest.mock('../components/ElegirClienteVenta', () => ({
  ElegirClienteVenta: ({ onElegir }: { onElegir: (c: object) => void }) => (
    <>
      {mockBoton('Elegir Tarantino', () => onElegir({ id: 'c7', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' }))}
      {mockBoton('Elegir Mitre', () => onElegir({ id: 'c8', direccion: 'Mitre 20', nombreFantasia: 'Kiosco Mitre' }))}
    </>
  ),
}))
jest.mock('../components/CatalogoVenta', () => ({
  CatalogoVenta: ({ onVerVenta }: { onVerVenta: () => void }) => mockBoton('Ver venta', onVerVenta),
}))
jest.setTimeout(30_000)

const ESPERA = { timeout: 5000 }
const TODOS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }
const GRABADA = { ventaId: 'v9', version: 1, message: 'Pedido creado.', estado: 2 }
const REPETIDA = { ...GRABADA, message: 'La venta ya había sido creada con esta clave de idempotencia (operación repetida).' }
const sinRespuesta = () => Promise.reject(new ApiError(500, 'Error interno'))
const sinSenal = () => Promise.reject(new TypeError('Network request failed'))
const grabada = () => Promise.resolve(GRABADA)

interface EnServidor { version: number; items: { productoId: string; cantidad: number }[]; descartado?: boolean; vendido?: boolean }
let servidor: Record<string, EnServidor>
/** Los ids no se repiten entre pruebas: la app recuerda, mientras está abierta, qué borradores usó. */
let nacidos = 0
let nacer: () => Promise<unknown>
/** Lo que contesta cada alta, en orden (la última se repite). */
let respuestas: (() => Promise<unknown>)[]
/** Las claves que había en el teléfono cuando salió cada alta. */
let enDiscoAlSalir: string[]
const enDisco = () => storage.getAllKeys().filter((k) => k.startsWith('idempotencia:')).map((k) => storage.getString(k)).join()

const idDe = (url: string) => url.split('/')[4].toLowerCase()
const nace = () => {
  nacidos += 1
  servidor[`n${nacidos}`] = { version: 1, items: [] }
  return Promise.resolve({ ventaId: `n${nacidos}`, version: 1, message: 'Borrador creado.' })
}
const detalleDe = (id: string) => ({
  venta: { id, clienteId: 'c7', version: servidor[id].version, estado: 1, tipoOperacion: 1, porcentajeDescuento: 0, metodoEntrega: 2, metodoEntregaNombre: 'RetiroEnLocal', fechaEntrega: null, cargoFleteAmount: 0, observaciones: '', activo: !servidor[id].descartado },
  detalles: servidor[id].items.map((i) => ({ id: `d-${i.productoId}`, productoNombre: 'Pala', precioUnitario: 2496, porcentajeDescuentoItem: 0, stockDisponible: 100, ...i })),
  bultos: [],
})
const pala = producto({ real: 100, disponible: 100 })

/** La app abierta de cero. `cerrar` es matarla. */
function abrirApp(props: React.ComponentProps<typeof VentaNuevaPantalla> = {}) {
  useCarritoVenta.setState({ lineas: [] })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const { unmount } = render(<QueryClientProvider client={qc}><VentaNuevaPantalla {...props} /></QueryClientProvider>)
  return { cerrar: async () => { unmount(); await pasa(50) } }
}
const pasa = (ms: number) => act(() => new Promise<void>((r) => { setTimeout(r, ms) }))
const tocar = async (name: string | RegExp) => userEvent.press(await screen.findByRole('button', { name }, ESPERA))
const poner = (cantidad: number) => act(() => useCarritoVenta.setState({ lineas: [{ productoId: 'p1', producto: pala, cantidad, descuentoPct: 0 }] }))
async function armar(cliente = 'Elegir Tarantino') {
  await tocar(cliente)
  await tocar(/^Continuar a productos/)
  poner(3)
  await tocar('Ver venta')
}
async function confirmar() {
  const aEntrega = screen.queryByRole('button', { name: 'Continuar a entrega' })
  if (aEntrega) {
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar a entrega' })).toBeEnabled(), ESPERA)
    await tocar('Continuar a entrega')
  }
  const antes = altas().length
  await tocar('Confirmar venta')
  await waitFor(() => expect(altas().length).toBe(antes + 1), ESPERA)
  await pasa(50)
}
const retomada = () => screen.findByText('Paso 3 de 4', undefined, ESPERA)
const altas = () => mockPost.mock.calls.filter(([u]) => u === '/api/v1/Ventas').map(([, c]) => c as { claveIdempotencia: string; borradorId?: string; items: unknown[] })
const claves = () => altas().map((a) => a.claveIdempotencia)
/** El borrador `n` con sus productos ya autoguardados, así al reabrir vuelve con ellos. */
const autoguardado = () => waitFor(() => expect(servidor[`n${nacidos}`].items).toHaveLength(1), ESPERA)

beforeEach(() => {
  storage.clearAll()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockReplace.mockReset()
  servidor = {}
  nacer = nace
  respuestas = [grabada]
  enDiscoAlSalir = []
  mockPost.mockReset().mockImplementation((url: string) => {
    if (url === '/api/v1/Ventas') {
      enDiscoAlSalir.push(enDisco())
      return respuestas.length > 1 ? respuestas.shift()!() : respuestas[0]()
    }
    if (url === '/api/v1/Ventas/borradores') return nacer()
    if (url.endsWith('/descartar-borrador')) { if (servidor[idDe(url)]) servidor[idDe(url)].descartado = true; return Promise.resolve(true) }
    return Promise.resolve(undefined)
  })
  mockPut.mockReset().mockImplementation((url: string, b: EnServidor) => {
    const v = servidor[idDe(url)]
    if (v.vendido) return convertido({ ventaId: 'v9', version: 3, message: 'x' })()
    if (v.descartado) return Promise.reject(new ApiError(409, 'Este borrador fue descartado.', undefined, 'VentaBorradorDescartado'))
    servidor[idDe(url)] = { version: v.version + 1, items: b.items.map(({ productoId, cantidad }) => ({ productoId, cantidad })) }
    return Promise.resolve({ ventaId: idDe(url), version: v.version + 1, message: 'ok' })
  })
  mockGet.mockReset().mockImplementation((url: string) => {
    const venta = /^\/api\/v1\/Ventas\/([^/]+)$/.exec(url)?.[1]
    if (venta && servidor[venta]) return Promise.resolve(detalleDe(venta))
    if (url.startsWith('/api/v1/socios-comerciales/c')) return Promise.resolve({ id: url.split('/').pop(), direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })
    if (url.startsWith('/api/v1/Productos/catalogo-stock')) return Promise.resolve({ items: [pala], hasNextPage: false })
    return Promise.resolve(url.includes('dias-entrega') ? TODOS : url.includes('feriados') ? [] : undefined)
  })
  useAuthStore.setState({ user: { id: 'u1', username: 'u', roles: [], permissions: [] } as never })
})
afterEach(() => jest.restoreAllMocks())

const BORRADOR_YA_CONVERTIDO = 'Este borrador ya se convirtió en la venta A00419. Revisala antes de cargar otra igual.'
const convertido = (data?: object) => () => Promise.reject(new ApiError(409, BORRADOR_YA_CONVERTIDO, undefined, 'BorradorYaConvertido', data))
const YA_ES_VENTA = 'Este borrador ya se convirtió en una venta. Buscala en Ventas antes de cargarla de nuevo.'
const PUEDE_SER_VENTA = 'Este borrador se cerró y puede que ya sea una venta. Buscala en Ventas antes de cargarla de nuevo.'
const descartes = () => mockPost.mock.calls.filter(([u]) => String(u).endsWith('/descartar-borrador')).map(([u]) => idDe(u))
const mensajeFinal = () => tomarMensajeDeVenta('v9', (mockReplace.mock.calls[0][0].params as { aviso: string }).aviso)
const vigente = () => `n${nacidos}`

describe('S2: la venta dice de qué borrador salió', () => {
  it('el alta lleva el id del borrador en uso, y el que convirtió el servidor no se vuelve a descartar', async () => {
    abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    expect(altas()[0].borradorId).toBe(vigente())
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1))
    await pasa(100)
    expect(descartes()).toEqual([])
    expect(useCarritoVenta.getState().lineas).toEqual([])
    expect(leerCarritoSinBorrador()).toBeNull()
  })

  it('sin borrador se confirma igual, sin el campo', async () => {
    nacer = sinSenal
    abrirApp()
    await armar()
    await confirmar()
    expect(altas()[0]).not.toHaveProperty('borradorId')
    expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ id: 'v9' }) }))
  })

  it('la que queda en el teléfono también lo lleva', async () => {
    respuestas = [sinSenal]
    abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    expect(leerCola('u1')[0]).toMatchObject({ alta: { borradorId: vigente() }, borradorId: vigente() })
  })

  it('el borrador nace entre dos intentos: misma clave, y no cuenta como haber cambiado el pedido', async () => {
    let soltar = () => {}
    nacer = () => new Promise((r) => { soltar = () => { void nace().then(r) } })
    respuestas = [sinRespuesta, () => Promise.resolve(REPETIDA)]
    abrirApp()
    await armar()
    await confirmar()
    await act(async () => { soltar(); await new Promise((r) => setTimeout(r, 50)) })
    await autoguardado()
    await confirmar()
    expect(altas().map((a) => a.borradorId)).toEqual([undefined, vigente()])
    expect(claves()[1]).toBe(claves()[0])
    expect(mensajeFinal()).toBe('El pedido ya estaba grabado.')
  })

  it('si el servidor devolvió la de un intento anterior, el borrador no lo cerró él: se descarta como siempre', async () => {
    respuestas = [() => Promise.resolve(REPETIDA)]
    abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    await waitFor(() => expect(descartes()).toEqual([vigente()]), ESPERA)
  })
})

describe('S2: el borrador ya era una venta (409 BorradorYaConvertido)', () => {
  it('lleva a esa venta, dice que lo de ahora no se grabó y limpia el teléfono', async () => {
    respuestas = [convertido({ ventaId: 'v9', version: 3, message: 'x' })]
    abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    expect(altas()).toHaveLength(1)
    expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/(tabs)/ventas/guardada', params: expect.objectContaining({ id: 'v9' }) }))
    expect(mensajeFinal()).toBe(`${BORRADOR_YA_CONVERTIDO} Lo que cargaste recién no se grabó.`)
    expect(enDisco()).not.toContain(claves()[0])
    expect(useCarritoVenta.getState().lineas).toEqual([])
    await pasa(100)
    expect(descartes()).toEqual([])
  })

  it('sin la venta en la respuesta: lo dice, no navega, y seguir editando no crea otro borrador para venderlo dos veces', async () => {
    respuestas = [convertido()]
    abrirApp()
    await armar()
    await autoguardado()
    const viejo = vigente()
    await confirmar()
    expect(await screen.findByText(BORRADOR_YA_CONVERTIDO)).toBeTruthy()
    expect(mockReplace).not.toHaveBeenCalled()
    expect(enDisco()).toContain(claves()[0])

    servidor[viejo].descartado = true
    poner(13)
    await waitFor(() => expect(mockPut.mock.calls.at(-1)?.[1].items[0].cantidad).toBe(13), ESPERA)
    await pasa(100)
    expect(vigente()).toBe(viejo)
    await confirmar()
    expect(altas()[1].borradorId).toBe(viejo)
  })

  it('reabierto mientras la cola lo vendía: editarlo no crea otro, avisa que ya es una venta', async () => {
    respuestas = [sinSenal]
    const app = abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    const viejo = vigente()
    expect(leerCola('u1')).toHaveLength(1)
    await app.cerrar()
    abrirApp({ abrir: { ventaId: viejo, modo: 'retomar', tipo: 'Pedido' } })
    await retomada()
    servidor[viejo].descartado = true
    poner(13)
    expect(await screen.findByText(new RegExp(YA_ES_VENTA), undefined, ESPERA)).toBeTruthy()
    expect(vigente()).toBe(viejo)
  })

  it('vendido desde otro lado mientras se editaba: el autoguardado dice en qué venta terminó y no nace otro', async () => {
    respuestas = [convertido({ ventaId: 'v9', version: 3, message: 'x' })]
    abrirApp()
    await armar()
    await autoguardado()
    const viejo = vigente()
    servidor[viejo].vendido = true
    poner(13)
    expect(await screen.findByText(new RegExp(BORRADOR_YA_CONVERTIDO), undefined, ESPERA)).toBeTruthy()
    expect(screen.queryByText(/se cambió desde otro lado/)).toBeNull()
    expect(vigente()).toBe(viejo)
    await confirmar()
    expect(altas().map((a) => a.borradorId)).toEqual([viejo])
    expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ id: 'v9' }) }))
  })
})

describe('S2: retomar un borrador que ya no está', () => {
  async function sinRespuestaYCerrada() {
    respuestas = [sinRespuesta]
    const app = abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    await app.cerrar()
    servidor[vigente()].descartado = true
  }

  it('con una confirmación sin respuesta: manda a buscarla en Ventas y no suelta la clave', async () => {
    await sinRespuestaYCerrada()
    abrirApp()
    expect(await screen.findByText(PUEDE_SER_VENTA, undefined, ESPERA)).toBeTruthy()
    expect(screen.queryByText(/Empezá una venta nueva/)).toBeNull()
    expect(enDisco()).toContain(claves()[0])
  })

  it('abierto a propósito: el mismo cuidado', async () => {
    await sinRespuestaYCerrada()
    abrirApp({ abrir: { ventaId: vigente(), modo: 'retomar', tipo: 'Pedido' } })
    expect(await screen.findByText(PUEDE_SER_VENTA, undefined, ESPERA)).toBeTruthy()
  })

  it('nunca se confirmó: se descartó y punto, como antes', async () => {
    const app = abrirApp()
    await armar()
    await autoguardado()
    await app.cerrar()
    servidor[vigente()].descartado = true
    abrirApp()
    expect(await screen.findByText('El borrador anterior se descartó. Empezá una venta nueva.', undefined, ESPERA)).toBeTruthy()
  })
})
