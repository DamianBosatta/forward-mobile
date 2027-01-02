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

/** S8 (auditoría 12): se mata la app en cada escritura al disco y, al volver, queda una sola venta. El mismo armado que `claveDeVentaEnDisco.test.tsx`. */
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
const convertido = (data: object) => () => Promise.reject(new ApiError(409, 'Este borrador ya se convirtió en una venta.', undefined, 'BorradorYaConvertido', data))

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


/**
 * Un servidor que cumple el contrato de POST /Ventas (clave primero, después el borrador) y todas las
 * combinaciones de corte. Invariante: de un carrito sale UNA venta, nunca dos ni ninguna.
 */
type Corte = 'no llegó' | 'se grabó'
type Falla = '500' | '503' | 'sin red'
interface Venta { id: string; clave: string; cuerpo: string; items: unknown }
let ventas: Venta[]
let conData: boolean
let cortes: { corte: Corte; falla: Falla }[]
const error = (f: Falla) => f === 'sin red' ? new TypeError('Network request failed') : new ApiError(Number(f), 'Error interno')
const huella = (c: Record<string, unknown>) => JSON.stringify([c.clienteId, c.items, c.tipoOperacion])
function alta(c: Record<string, unknown>) {
  const clave = String(c.claveIdempotencia)
  const b = typeof c.borradorId === 'string' ? c.borradorId.toLowerCase() : undefined
  const previa = ventas.find((v) => v.clave === clave)
  const dto = (v: Venta, message: string) => ({ ventaId: v.id, version: 1, message, estado: 2 })
  if (previa) {
    if (previa.cuerpo === huella(c)) return dto(previa, REPETIDA.message)
    throw new ApiError(409, 'Clave usada con otro cuerpo.', undefined, 'ClaveIdempotenciaConOtroCuerpo', dto(previa, 'x'))
  }
  if (b && servidor[b]?.vendido) throw new ApiError(409, 'Este borrador ya se convirtió en la venta A1.', undefined, 'BorradorYaConvertido', conData ? dto(ventas[0], 'x') : undefined)
  const v = { id: `v${ventas.length + 1}`, clave, cuerpo: huella(c), items: c.items }
  ventas.push(v)
  if (b && servidor[b]) Object.assign(servidor[b], { vendido: true, descartado: true })
  return dto(v, 'Pedido creado.')
}
function modelo() {
  const post = mockPost.getMockImplementation()!
  mockPost.mockImplementation(async (url: string, c: Record<string, unknown>) => {
    if (url === '/api/v1/Ventas/vista-previa') return { total: 7488, totalNeto: 7488, rechazos: [], lineas: [{ productoId: 'p1', precioBase: 2496 }] }
    if (url !== '/api/v1/Ventas') return post(url, c)
    const x = cortes.shift()
    if (x?.corte === 'no llegó') throw error(x.falla)
    const r = alta(c)
    if (x) throw error(x.falla)
    return r
  })
  const get = mockGet.getMockImplementation()!
  mockGet.mockImplementation((url: string) => /\/Ventas\/v\d+$/.test(url)
    ? Promise.resolve({ venta: { id: url.split('/').pop(), codigoPedido: 'A1', numeroPedido: 1, estado: 2, version: 1 } }) : get(url))
}
const { enviarPendientes } = jest.requireActual('@/features/venta-sin-senal/lib/enviar') as typeof import('@/features/venta-sin-senal/lib/enviar')
const vaciarCola = async () => { await act(async () => { await enviarPendientes('u1') }); await pasa(50) }
const vigente = () => `n${nacidos}`
const enPantalla = () => screen.queryByRole('button', { name: 'Confirmar venta' }) ?? screen.queryByRole('button', { name: 'Continuar a entrega' })

/** Todo lo que hay en el disco y en el servidor justo después de una escritura: un punto donde Android puede matar la app. */
interface Foto { que: string; disco: [string, string][]; ventas: Venta[]; servidor: Record<string, EnServidor> }
const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const disco = () => storage.getAllKeys().flatMap((k): [string, string][] => { const v = storage.getString(k); return v === undefined ? [] : [[k, v]] })

describe('S8: la app muere entre dos escrituras', () => {
  beforeEach(() => { ventas = []; conData = true; cortes = []; modelo() })

  it.each((['con borrador', 'sin borrador'] as const).flatMap((b) => (['contesta bien', 'sin red, no llegó', 'sin red, se grabó', '500, se grabó'] as const).map((c) => [b, c] as const)))(
    '%s, %s: en cada punto queda una sola venta', async (borrador, caso) => {
      if (borrador === 'sin borrador') nacer = sinSenal
      if (caso !== 'contesta bien') cortes = [{ corte: caso.endsWith('no llegó') ? 'no llegó' : 'se grabó', falla: caso.startsWith('500') ? '500' : 'sin red' }]
      const app = abrirApp()
      await armar()
      if (borrador === 'con borrador') await autoguardado()
      const fotos: Foto[] = []
      const foto = (que: string) => { fotos.push({ que, disco: disco(), ventas: copia(ventas), servidor: copia(servidor) }) }
      const set = storage.set.bind(storage)
      const remove = storage.remove.bind(storage)
      const e1 = jest.spyOn(storage, 'set').mockImplementation((k, v) => { set(k, v); foto(`set ${k}`) })
      const e2 = jest.spyOn(storage, 'remove').mockImplementation((k) => { const r = remove(k); foto(`remove ${k}`); return r })
      await confirmar()
      await pasa(100)
      e1.mockRestore(); e2.mockRestore()
      await app.cerrar()
      expect(fotos.length).toBeGreaterThan(0)
      const resultado: string[] = []
      for (const f of fotos) {
        storage.clearAll()
        for (const [k, v] of f.disco) storage.set(k, v)
        ventas = copia(f.ventas); servidor = copia(f.servidor); cortes = []
        const otra = abrirApp()
        await pasa(600)
        let hizo = 'nada en pantalla'
        if (enPantalla()) { await confirmar(); hizo = 'confirmó' }
        else if (screen.queryByText(/puede que ya sea una venta|ya es una venta/)) hizo = 'aviso'
        await otra.cerrar()
        await vaciarCola()
        const cola = leerCola('u1').map((v) => v.estado.tipo)
        resultado.push(`${f.que.replace(/[0-9a-f-]{30,}/g, '#')} | ${hizo} | ventas ${ventas.length} | cola ${cola.join()}`)
      }
      expect(resultado.filter((r) => !r.includes('ventas 1'))).toEqual([])
    }, 120_000)

  it('sin borrador y ya en la cola: al reabrir el carrito no vuelve', async () => {
    nacer = sinSenal
    cortes = [{ corte: 'no llegó', falla: 'sin red' }]
    const app = abrirApp()
    await armar(); await confirmar(); await app.cerrar()
    expect(leerCola('u1')).toHaveLength(1)
    abrirApp()
    await pasa(600)
    expect(enPantalla()).toBeNull()
  })

  it('control: si la clave se pierde del disco, el modelo sí ve dos ventas', async () => {
    nacer = sinSenal
    cortes = [{ corte: 'se grabó', falla: '500' }]
    const app = abrirApp()
    await armar(); await confirmar(); await app.cerrar()
    storage.getAllKeys().filter((k) => k.startsWith('idempotencia:')).forEach((k) => storage.remove(k))
    abrirApp()
    await retomada()
    await confirmar()
    expect(ventas).toHaveLength(2)
  })
})

describe('S8: salir de un borrador que otro pasó a pedido y que el servidor no deja descartar', () => {
  beforeEach(() => { ventas = [{ id: 'v1', clave: 'web', cuerpo: '', items: [] }]; conData = false; cortes = []; modelo() })
  it('descartar, rechazado, no deja al vendedor encerrado', async () => {
    const post = mockPost.getMockImplementation()!
    mockPost.mockImplementation((url: string, c: unknown) => url.endsWith('/descartar-borrador')
      ? Promise.reject(new ApiError(400, 'Esa venta ya no es un borrador.', undefined, 'VentaBorradorNoDescartable' as never)) : post(url, c))
    const app = abrirApp()
    await armar(); await autoguardado()
    servidor[vigente()].vendido = true
    await confirmar()
    expect(await screen.findByText(/ya se convirtió/)).toBeTruthy()
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, b) => { void b?.find((x) => x.text === 'Descartar')?.onPress?.() })
    await tocar('Descartar borrador')
    await pasa(3000)
    // No queda encerrado: puede salir y, al volver, no se le vuelve a ofrecer lo que ya es una venta.
    await app.cerrar()
    servidor[vigente()].descartado = true
    abrirApp()
    await pasa(600)
    expect(enPantalla()).toBeNull()
    expect(ventas).toHaveLength(1)
  })
})
