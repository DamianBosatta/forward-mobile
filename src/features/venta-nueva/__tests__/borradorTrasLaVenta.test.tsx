import React, { useState } from 'react'
import { Alert } from 'react-native'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { leerBorrador } from '@/core/borradores/almacen'
import { cambiarEstado, encolarVenta, leerCola } from '@/features/venta-sin-senal'
import { CLAVE_VENTA_EN_CURSO, VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { sigueIgual } from '../lib/descartarSiNoCambio'
import { producto } from '../__testing__/producto'

// The draft of a sale that already ended (docs: odd/tasks/borradores-en-cero-app.md, S2 and S3).
const mockPost = jest.fn()
const mockGet = jest.fn()
const mockPut = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a) },
}))
const mockReplace = jest.fn()
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: mockReplace }) }))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => undefined, reintentar: jest.fn(), enVivo: () => false },
}))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
const mockBoton = (label: string, onPress: () => void) => {
  const { Pressable: P, Text: T } = require('react-native')
  return <P accessibilityRole="button" onPress={onPress}><T>{label}</T></P>
}
jest.mock('../components/ElegirClienteVenta', () => ({
  ElegirClienteVenta: ({ onElegir }: { onElegir: (c: object) => void }) =>
    mockBoton('Elegir Tarantino', () => onElegir({ id: 'c1', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })),
}))
jest.mock('../components/CatalogoVenta', () => ({
  CatalogoVenta: ({ onVerVenta }: { onVerVenta: () => void }) => mockBoton('Ver venta', onVerVenta),
}))

const { ApiError } = jest.requireActual('@/core/api/client')
const DIAS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }

/** Like the route: once a sale ends the screen mounts from scratch for the next one. */
function Ruta() {
  const [vez, setVez] = useState(0)
  return <VentaNuevaPantalla key={vez} alTerminar={() => setVez((v) => v + 1)} />
}
const abrir = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><Ruta /></QueryClientProvider>,
)
const pulsar = async (name: string | RegExp) => userEvent.press(await screen.findByRole('button', { name }))
const pala = producto({ real: 100, disponible: 100 })
async function armar() {
  await pulsar('Elegir Tarantino')
  await pulsar(/^Continuar a productos/)
  act(() => useCarritoVenta.setState({ lineas: [{ productoId: 'p1', producto: pala, cantidad: 3, descuentoPct: 0 }] }))
}
async function confirmar() {
  await pulsar('Ver venta')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar a entrega' })).toBeEnabled())
  await pulsar('Continuar a entrega')
  await pulsar('Confirmar venta')
}
const asentar = () => act(async () => { await new Promise((r) => setTimeout(r, 50)) })
const alDescartar = (id: string) => mockPost.mock.calls.filter(([u]) => u === `/api/v1/Ventas/${id}/descartar-borrador`)
const descartes = () => mockPost.mock.calls.map(([u]) => String(u)).filter((u) => u.endsWith('/descartar-borrador'))

// The screen remembers, while the app is open, which drafts a sale used: ids do not repeat between these tests.
/** What each POST answers; the draft creations go in order (the last one repeats). */
let nacimientos: (() => Promise<unknown>)[]
let alta: () => Promise<unknown>
let descarte: () => Promise<unknown>
const nace = (ventaId: string) => async () => ({ ventaId, version: 7, message: '' })
/** A draft creation that stays in flight until the test releases it. */
function retenido() {
  let soltar: (ventaId: string) => void = () => undefined
  const promesa = new Promise((r) => { soltar = (ventaId) => r({ ventaId, version: 7, message: '' }) })
  return { pedido: () => promesa, soltar: (ventaId: string) => act(async () => { soltar(ventaId); await new Promise((r) => setTimeout(r, 50)) }) }
}

beforeEach(() => {
  storage.clearAll()
  useCarritoVenta.setState({ lineas: [] })
  jest.spyOn(Alert, 'alert').mockClear().mockImplementation(() => {})
  mockReplace.mockReset()
  nacimientos = [nace('b1')]
  alta = async () => ({ ventaId: 'v9', version: 1, message: 'Pedido creado.', estado: 2 })
  descarte = async () => true
  mockPost.mockReset().mockImplementation((url: string) => {
    if (url === '/api/v1/Ventas') return alta()
    if (url.endsWith('/descartar-borrador')) return descarte()
    if (url === '/api/v1/Ventas/borradores') return nacimientos.length > 1 ? nacimientos.shift()!() : nacimientos[0]()
    return Promise.resolve(undefined)
  })
  mockPut.mockReset().mockImplementation((_u: string, b: { version: number }) => Promise.resolve({ ventaId: 'b1', version: b.version + 1, message: 'ok' }))
  mockGet.mockReset().mockImplementation((url: string) => {
    // Reread before deleting it: a draft as it was born, empty and with its first version.
    const id = /^\/api\/v1\/Ventas\/([^/]+)$/.exec(url)?.[1]
    if (id) return Promise.resolve({ venta: { id, version: 7 }, detalles: [] })
    return Promise.resolve(url.includes('dias-entrega') ? DIAS : url.includes('feriados') ? [] : undefined)
  })
  useAuthStore.setState({ user: { id: 'u1', username: 'u', roles: [], permissions: [] } as never })
})

describe('S2: un borrador que termina de crearse después de que la venta terminó se descarta solo', () => {
  it('el borrador tarda, se confirma el pedido y después nace: se descarta ese borrador', async () => {
    const lento = retenido()
    nacimientos = [lento.pedido]
    abrir()
    await armar()
    await confirmar()
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1))
    expect(descartes()).toEqual([])

    await lento.soltar('b1')

    expect(alDescartar('b1')).toHaveLength(1)
    expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).toBeNull()
  })

  it('la fila que vuelve tarde ya es el borrador de la venta nueva (mismo cliente): no se descarta', async () => {
    const lento = retenido()
    nacimientos = [lento.pedido, nace('b1')]
    abrir()
    await armar()
    await confirmar()
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1))
    await armar()
    await waitFor(() => expect(leerBorrador<{ ventaId: string }>(CLAVE_VENTA_EN_CURSO)?.valor.ventaId).toBe('b1'))

    await lento.soltar('B1')

    expect(descartes()).toEqual([])
  })

  it('la venta nueva del mismo cliente todavía espera su borrador, que puede ser la misma fila: no se descarta', async () => {
    const primero = retenido()
    const segundo = retenido()
    nacimientos = [primero.pedido, segundo.pedido]
    abrir()
    await armar()
    await confirmar()
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1))
    await armar()

    await primero.soltar('b1')
    expect(descartes()).toEqual([])
    await segundo.soltar('b1')
    expect(descartes()).toEqual([])
    expect(leerBorrador<{ ventaId: string }>(CLAVE_VENTA_EN_CURSO)?.valor.ventaId).toBe('b1')
  })

  it('el borrador tardío no toca la venta nueva: ni su carrito guardado en el teléfono ni su borrador', async () => {
    const lento = retenido()
    nacimientos = [lento.pedido, nace('b2')]
    abrir()
    await armar()
    await confirmar()
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1))
    await armar()
    await waitFor(() => expect(leerBorrador<{ ventaId: string }>(CLAVE_VENTA_EN_CURSO)?.valor.ventaId).toBe('b2'))

    await lento.soltar('tarde-1')

    expect(descartes()).toEqual(['/api/v1/Ventas/tarde-1/descartar-borrador'])
    expect(leerBorrador<{ ventaId: string }>(CLAVE_VENTA_EN_CURSO)?.valor.ventaId).toBe('b2')
  })

  it('sin señal la venta queda en la cola: el borrador vacío que nace después se descarta y la venta sigue en la cola', async () => {
    const lento = retenido()
    nacimientos = [lento.pedido]
    alta = () => Promise.reject(new TypeError('Network request failed'))
    abrir()
    await armar()
    await confirmar()
    await waitFor(() => expect(leerCola('u1')).toHaveLength(1))

    await lento.soltar('tarde-2')

    expect(alDescartar('tarde-2')).toHaveLength(1)
    expect(leerCola('u1')[0].alta.items).toEqual([expect.objectContaining({ productoId: 'p1', cantidad: 3 })])
  })

  it('la cola puede estar creando un borrador propio (S4): el que llega tarde no se descarta', async () => {
    const lento = retenido()
    nacimientos = [lento.pedido]
    abrir()
    await armar()
    await confirmar()
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1))
    const { alta: cuerpo } = encolarVenta('u1', {
      alta: { clienteId: 'c1', depositoId: 'd1', tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false, descuentoGeneral: 0, items: [{ productoId: 'p1', cantidad: 1, descuentoPorcentaje: 0 }], claveIdempotencia: 'k-cola' },
      cliente: {}, visto: { total: 1, precios: {} },
    })
    cambiarEstado('u1', cuerpo.claveIdempotencia!, { tipo: 'esperando', fase: { paso: 'creandoBorrador', desde: Date.now(), totalServidor: null }, intentos: 0 })

    await lento.soltar('tarde-3')

    expect(descartes()).toEqual([])
  })

  it('el borrador nace mientras el alta está en vuelo: también se descarta al confirmar', async () => {
    const lento = retenido()
    nacimientos = [lento.pedido]
    let grabar: (r: object) => void = () => undefined
    alta = () => new Promise((r) => { grabar = r })
    abrir()
    await armar()
    await confirmar()
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas', expect.anything()))
    await lento.soltar('b1')
    expect(descartes()).toEqual([])

    await act(async () => grabar({ ventaId: 'v9', version: 1, message: 'ok', estado: 2 }))

    await waitFor(() => expect(alDescartar('b1')).toHaveLength(1))
  })
})

describe('S3: al confirmar con señal el borrador se borra sin demorar la venta', () => {
  // La que ya había grabado un intento anterior: el borrador no lo cerró este pedido y lo descarta la app. Recién grabada lo cierra
  // el servidor (`ventaConBorrador.test.tsx`).
  beforeEach(() => {
    alta = async () => ({ ventaId: 'v9', version: 1, message: 'La venta ya había sido creada con esta clave de idempotencia (operación repetida).', estado: 2 })
  })
  const listo = async () => {
    abrir()
    await armar()
    await waitFor(() => expect(mockPut).toHaveBeenCalled(), { timeout: 3000 })
    await asentar()
  }

  it('el descarte devuelve 409 una vez: se reintenta una sola vez y la venta queda grabada', async () => {
    const respuestas = [() => Promise.reject(new ApiError(409, 'El registro cambió.')), async () => true]
    descarte = () => respuestas.shift()!()
    await listo()
    await confirmar()
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(alDescartar('b1')).toHaveLength(2))
    await asentar()
    expect(alDescartar('b1')).toHaveLength(2)
  })

  it('una falla de red se reintenta una vez; si vuelve a fallar no se insiste ni se avisa', async () => {
    descarte = () => Promise.reject(new TypeError('Network request failed'))
    await listo()
    await confirmar()
    await waitFor(() => expect(alDescartar('b1')).toHaveLength(2))
    await asentar()
    expect(alDescartar('b1')).toHaveLength(2)
    expect(mockReplace).toHaveBeenCalledTimes(1)
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it('un rechazo del servidor (400) no se reintenta', async () => {
    descarte = () => Promise.reject(new ApiError(400, 'Ya no es un borrador.'))
    await listo()
    await confirmar()
    await waitFor(() => expect(alDescartar('b1')).toHaveLength(1))
    await asentar()
    expect(alDescartar('b1')).toHaveLength(1)
  })

  it('el descarte que nunca responde no demora la venta: se muestra como grabada igual', async () => {
    descarte = () => new Promise(() => undefined)
    await listo()
    await confirmar()
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1))
    expect(alDescartar('b1')).toHaveLength(1)
  })

  it('espera el autoguardado en vuelo antes de descartar (así el descarte no choca con él), sin demorar la venta', async () => {
    let guardar: (r: object) => void = () => undefined
    mockPut.mockImplementation(() => new Promise((r) => { guardar = r }))
    await listo()
    await confirmar()
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1))
    await asentar()
    expect(descartes()).toEqual([])

    await act(async () => { guardar({ ventaId: 'b1', version: 8, message: 'ok' }) })

    await waitFor(() => expect(alDescartar('b1')).toHaveLength(1))
    expect(mockPut).toHaveBeenCalledTimes(1)
  })
})

describe('S4: sin señal el borrador queda hasta que la venta se grabe', () => {
  it('la venta se encola con el id de su borrador y no lo descarta', async () => {
    alta = () => Promise.reject(new TypeError('Network request failed'))
    abrir()
    await armar()
    await waitFor(() => expect(leerBorrador(CLAVE_VENTA_EN_CURSO)).not.toBeNull())
    await confirmar()
    await waitFor(() => expect(leerCola('u1')).toHaveLength(1))
    await asentar()
    expect(leerCola('u1')[0].borradorId).toBe('b1')
    expect(descartes()).toEqual([])
  })

  describe('con el borrador se guarda lo que se sabía de él, para no borrarlo si después cambia', () => {
    const encolarTrasGuardar = async () => {
      alta = () => Promise.reject(new TypeError('Network request failed'))
      abrir()
      await armar()
      await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(1), { timeout: 3000 })
      await confirmar()
      await waitFor(() => expect(leerCola('u1')).toHaveLength(1))
      return leerCola('u1')[0]
    }

    it('autoguardado al día: la versión del servidor', async () => {
      expect((await encolarTrasGuardar()).borradorConocido).toEqual({ version: 8, sinConfirmar: [] })
    })

    it('con un autoguardado en vuelo: también lo que se mandó, que puede entrar después', async () => {
      mockPut.mockImplementation(() => new Promise(() => undefined))
      const { borradorConocido } = await encolarTrasGuardar()
      expect(borradorConocido?.version).toBe(7)
      const { id: _id, version: _version, claveIdempotencia: _clave, ...valores } = mockPut.mock.calls[0][1]
      expect(valores.items).toHaveLength(1)
      expect(sigueIgual({ version: 8, valores }, borradorConocido)).toBe(true)
      expect(sigueIgual({ version: 8, valores: { ...valores, items: [...valores.items, { productoId: 'p2', cantidad: 1, descuentoPorcentaje: 0 }] } }, borradorConocido)).toBe(false)
    })

    it('si ya se sabía que cambió desde otro lado (409), no se guarda nada: queda', async () => {
      mockPut.mockRejectedValue(new ApiError(409, 'El registro cambió.'))
      const v = await encolarTrasGuardar()
      expect(v.borradorId).toBe('b1')
      expect(v).not.toHaveProperty('borradorConocido')
    })
  })
})
