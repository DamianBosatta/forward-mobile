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
import { descartarDeLaLista } from '../lib/ventaEnCurso'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { producto } from '../__testing__/producto'

/**
 * S8 (auditoría 12, MR-02/MF-01): la clave de la venta queda en el teléfono antes de mandarla. «Reabrir la app» es
 * desmontar todo y montar la pantalla de nuevo con otro caché: lo único que pasa de una a otra es lo guardado en disco.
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
const CON_LO_DE_ANTES = 'El pedido ya se había grabado con lo de antes. Revisalo y editalo si cambiaste algo.'
const sinRespuesta = () => Promise.reject(new ApiError(500, 'Error interno'))
const sinSenal = () => Promise.reject(new TypeError('Network request failed'))
const grabada = () => Promise.resolve(GRABADA)
const otroCuerpo = (data?: object) => () => Promise.reject(Object.assign(
  new ApiError(409, 'Esta clave de idempotencia ya se usó para grabar otro pedido.'), { codigo: 'ClaveIdempotenciaConOtroCuerpo', data }))

interface EnServidor { version: number; items: { productoId: string; cantidad: number }[]; descartado?: boolean }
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
const altas = () => mockPost.mock.calls.filter(([u]) => u === '/api/v1/Ventas').map(([, c]) => c as { claveIdempotencia: string; items: unknown[] })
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

describe('S8: la respuesta se perdió y la app se cerró', () => {
  it('la clave ya está en el teléfono cuando sale el pedido, y al reabrir y confirmar se manda la misma', async () => {
    respuestas = [sinRespuesta, () => Promise.resolve(REPETIDA)]
    const app = abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    expect(enDiscoAlSalir[0]).toContain(claves()[0])
    await app.cerrar()

    abrirApp()
    await retomada()
    await confirmar()
    expect(claves()).toHaveLength(2)
    expect(claves()[1]).toBe(claves()[0])
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1))
    expect(enDisco()).not.toContain(claves()[0])
  })

  it('sin borrador (no se pudo crear): el carrito guardado en el teléfono vuelve con su clave', async () => {
    nacer = sinSenal
    respuestas = [sinRespuesta, grabada]
    const app = abrirApp()
    await armar()
    await confirmar()
    await app.cerrar()
    expect(leerCarritoSinBorrador()).not.toBeNull()

    abrirApp()
    await retomada()
    await confirmar()
    expect(claves()[1]).toBe(claves()[0])
  })

  it('el carrito que volvió consigue su borrador y la app se cierra otra vez: la clave sigue siendo la misma', async () => {
    nacer = sinSenal
    respuestas = [sinRespuesta]
    let app = abrirApp()
    await armar()
    await confirmar()
    await app.cerrar()
    nacer = nace
    app = abrirApp()
    await retomada()
    await waitFor(() => expect(leerCarritoSinBorrador()).toBeNull(), ESPERA)
    await autoguardado()
    await app.cerrar()

    abrirApp()
    await retomada()
    await confirmar()
    expect(claves()[1]).toBe(claves()[0])
  })

  it('el borrador nace con el pedido en vuelo: el reintento sigue con la misma clave', async () => {
    let soltar = () => {}
    nacer = () => new Promise((r) => { soltar = () => { void nace().then(r) } })
    let cortar = () => {}
    respuestas = [() => new Promise((_r, rechazar) => { cortar = () => rechazar(new ApiError(500, 'Error interno')) }), grabada]
    abrirApp()
    await armar()
    await confirmar()
    await act(async () => { soltar(); await new Promise((r) => setTimeout(r, 50)) })
    await act(async () => { cortar(); await new Promise((r) => setTimeout(r, 50)) })
    await confirmar()
    expect(claves()[1]).toBe(claves()[0])
  })
})

describe('S8: editar después de un corte no graba una segunda venta', () => {
  it('reabierta y con otra cantidad: va con la misma clave, y el 409 con la venta grabada lleva a ella y suelta la clave', async () => {
    respuestas = [sinRespuesta, otroCuerpo({ ventaId: 'v9', version: 3, message: 'x' })]
    const app = abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    await app.cerrar()

    abrirApp()
    await retomada()
    poner(13)
    await confirmar()
    expect(claves()[1]).toBe(claves()[0])
    expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ id: 'v9' }) }))
    expect(enDisco()).not.toContain(claves()[0])
  })

  it('el 409 sin la venta no prueba cuál quedó: la clave no se suelta', async () => {
    respuestas = [otroCuerpo()]
    abrirApp()
    await armar()
    await confirmar()
    expect(mockReplace).not.toHaveBeenCalled()
    expect(enDisco()).toContain(claves()[0])
  })

  it('reabierta, el 200 de la venta que ya existía avisa que quedó con lo de antes: no se sabe qué se mandó', async () => {
    respuestas = [sinRespuesta, () => Promise.resolve(REPETIDA)]
    const app = abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    await app.cerrar()
    abrirApp()
    await retomada()
    await confirmar()
    const { aviso } = mockReplace.mock.calls[0][0].params as { aviso: string }
    expect(tomarMensajeDeVenta('v9', aviso)).toBe(CON_LO_DE_ANTES)
  })

  it('el servidor ya descartó el borrador y nace otro en su lugar: la clave pasa al nuevo', async () => {
    respuestas = [sinRespuesta]
    const app = abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    const viejo = `n${nacidos}`
    servidor[viejo].descartado = true
    poner(13)
    await waitFor(() => expect(`n${nacidos}`).not.toBe(viejo), ESPERA)
    await autoguardado()
    await pasa(100)
    await app.cerrar()

    abrirApp()
    await retomada()
    await confirmar()
    expect(claves()[1]).toBe(claves()[0])
  })

  it.each((['con borrador', 'sin borrador'] as const).flatMap((b) => [500, 400].map((s) => [b, s] as const)))(
    '%s, al volver el primero da %s: el segundo avisa que quedó con lo de antes', async (b, status) => {
      if (b === 'sin borrador') nacer = sinSenal
      respuestas = [sinRespuesta, () => Promise.reject(new ApiError(status, 'x')), () => Promise.resolve(REPETIDA)]
      const app = abrirApp()
      await armar()
      if (b === 'con borrador') await autoguardado()
      await confirmar()
      await app.cerrar()
      abrirApp()
      await retomada()
      poner(7)
      await pasa(100)
      await confirmar()
      await confirmar()
      expect(claves()).toHaveLength(3)
      expect(new Set(claves()).size).toBe(1)
      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1), ESPERA)
      const { id, aviso } = mockReplace.mock.calls[0][0].params as { id: string; aviso: string }
      expect(tomarMensajeDeVenta(id, aviso)).toBe(CON_LO_DE_ANTES)
      expect(enDisco()).toBe('')
    })
})

describe('S8: cuándo se suelta la clave', () => {
  it('un rechazo del servidor (400) la deja: no prueba que un intento anterior no se haya grabado', async () => {
    respuestas = [() => Promise.reject(new ApiError(400, 'Dato inválido'))]
    abrirApp()
    await armar()
    await confirmar()
    expect(enDisco()).toContain(claves()[0])
  })

  it('grabada, no queda en el teléfono, y la venta siguiente usa otra', async () => {
    const app = abrirApp()
    await armar()
    await confirmar()
    expect(enDiscoAlSalir[0]).toContain(claves()[0])
    expect(enDisco()).not.toContain(claves()[0])
    await app.cerrar()
    abrirApp()
    await armar()
    await confirmar()
    expect(claves()[1]).not.toBe(claves()[0])
  })

  it('una venta a otro cliente no usa la clave de la que quedó sin respuesta, y retomar esa sí', async () => {
    respuestas = [sinRespuesta]
    let app = abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    const primera = `n${nacidos}`
    await app.cerrar()
    storage.remove(storage.getAllKeys().find((k) => k.includes(CLAVE_VENTA_EN_CURSO))!)

    app = abrirApp()
    await armar('Elegir Mitre')
    await autoguardado()
    await confirmar()
    await app.cerrar()
    abrirApp({ abrir: { ventaId: primera, modo: 'retomar', tipo: 'Pedido' } })
    await retomada()
    await confirmar()
    expect(claves()[1]).not.toBe(claves()[0])
    expect(claves()[2]).toBe(claves()[0])
  })

  it('pasa a la cola sin señal con la clave del primer intento, aunque la app se haya cerrado en el medio', async () => {
    respuestas = [sinRespuesta, sinSenal]
    const app = abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    await app.cerrar()
    abrirApp()
    await retomada()
    await confirmar()
    expect(leerCola('u1')).toEqual([expect.objectContaining({ clave: claves()[0], alta: expect.objectContaining({ claveIdempotencia: claves()[0] }) })])
    expect(enDisco()).not.toContain(claves()[0])
  })

  it('descartar el borrador desde la lista descarta su clave, recién cuando el servidor lo descartó', async () => {
    respuestas = [sinRespuesta]
    const app = abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    await app.cerrar()
    const id = `N${nacidos}`
    await expect(descartarDeLaLista(id, sinSenal)).rejects.toThrow()
    expect(enDisco()).toContain(claves()[0])
    await descartarDeLaLista(id, async () => true)
    expect(enDisco()).not.toContain(claves()[0])
  })

  it('descartar la venta en pantalla descarta su clave', async () => {
    respuestas = [sinRespuesta]
    abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    expect(enDisco()).toContain(claves()[0])
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botones) => { void botones?.find((x) => x.text === 'Descartar')?.onPress?.() })
    await tocar('Descartar borrador')
    await waitFor(() => expect(servidor[`n${nacidos}`].descartado).toBe(true), ESPERA)
    await pasa(50)
    expect(enDisco()).not.toContain(claves()[0])
  })

  it('otra persona en el mismo teléfono no hereda la clave, ni con el mismo borrador', async () => {
    respuestas = [sinRespuesta]
    const app = abrirApp()
    await armar()
    await autoguardado()
    await confirmar()
    await app.cerrar()
    useAuthStore.setState({ user: { id: 'u2', username: 'u2', roles: [], permissions: [] } as never })
    guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId: `n${nacidos}`, tipo: 'Pedido' })
    abrirApp()
    await retomada()
    await confirmar()
    expect(claves()[1]).not.toBe(claves()[0])
  })
})
