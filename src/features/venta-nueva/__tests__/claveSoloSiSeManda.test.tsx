import React from 'react'
import { act, renderHook } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { useConfirmarVenta } from '../hooks/useConfirmarVenta'
import { ERROR_IVA, MOTIVO_CALCULANDO_IVA } from '../components/TotalConIvaVista'
import { ventaDelBorrador } from '../lib/claveDeVenta'
import { tomarMensajeDeVenta } from '../lib/mensajeDeGuardada'
import { producto } from '../__testing__/producto'

/** S13 (auditoría 12, tanda 2): la clave nace recién cuando la venta se va a mandar, y una que venía de antes no se olvida de que venía de antes. */
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), put: jest.fn(), post: (...a: unknown[]) => mockPost(...a) },
}))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: (...a: unknown[]) => mockReplace(...a) }) }))
jest.mock('../hooks/useDepositoDeVenta', () => ({ useDepositoDeVenta: () => 'd1' }))

const YA_GRABADO = 'El pedido ya estaba grabado.'
const CON_LO_DE_ANTES = 'El pedido ya se había grabado con lo de antes. Revisalo y editalo si cambiaste algo.'
const pala = producto({ real: 100, disponible: 100 })
const GRABADA = { ventaId: 'v9', version: 1, message: 'Pedido creado.', estado: 2 }
const grabada = () => Promise.resolve(GRABADA)
const repetida = () => Promise.resolve({ ...GRABADA, repetida: true })
const sinRespuesta = () => Promise.reject(new ApiError(500, 'Error interno'))

const enDisco = () => storage.getAllKeys().filter((k) => k.startsWith('idempotencia:')).map((k) => storage.getString(k)).join()
/** Lo que había guardado en el teléfono cuando salió cada alta. */
let enDiscoAlSalir: string[]
/** Lo que contesta cada alta, en orden. */
let respuestas: (() => Promise<unknown>)[]
const altas = () => mockPost.mock.calls.filter(([u]) => u === '/api/v1/Ventas').map(([, c]) => c as { claveIdempotencia: string; items: { cantidad: number }[] })

interface Extra { cantidad?: number; totalConIva?: object }
/** La pantalla abierta con el borrador b1. Abrirla de nuevo es volver después de que se cerró la app. */
function abrir(inicial: Extra = {}) {
  const qc = new QueryClient()
  const borrador = {
    borrador: null, cerrar: jest.fn(), descartarSinEsperar: jest.fn(), paraLaCola: () => ({}), flush: jest.fn(),
    idVigente: () => 'b1', ventaDeAhora: () => ventaDelBorrador('b1'),
  }
  const { result, rerender, unmount } = renderHook(({ cantidad = 2, totalConIva }: Extra) => useConfirmarVenta({
    clienteId: 'c1', esPedido: true, descuentoGeneral: 0, borrador, alGuardar: jest.fn(), totalConIva,
    lineas: [{ productoId: 'p1', producto: pala, cantidad, descuentoPct: 0 }],
    cabecera: { metodoEntrega: 1, fecha: null, flete: 0, observaciones: '', conFactura: !!totalConIva },
  } as never), { initialProps: inicial, wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider> })
  return {
    cerrar: unmount,
    error: () => result.current.error,
    confirmar: async (extra: Extra = {}) => {
      rerender(extra)
      await act(async () => { await result.current.confirmar() })
    },
  }
}
const loQueLee = () => {
  expect(mockReplace).toHaveBeenCalledTimes(1)
  const { id, aviso } = mockReplace.mock.calls[0][0].params as { id: string; aviso: string }
  return tomarMensajeDeVenta(id, aviso)
}

beforeEach(() => {
  storage.clearAll()
  mockReplace.mockReset()
  enDiscoAlSalir = []
  respuestas = [grabada]
  mockPost.mockReset().mockImplementation((url: string) => {
    if (url !== '/api/v1/Ventas') return Promise.resolve([])
    enDiscoAlSalir.push(enDisco())
    return respuestas.shift()!()
  })
  useAuthStore.setState({ user: { id: 'u1', username: 'u', roles: [], permissions: [] } as never })
})

const NO_SE_MANDA: [string, Extra, string | RegExp][] = [
  ['una venta inválida', { cantidad: 0 }, /./],
  ['el IVA todavía calculándose', { totalConIva: { estado: 'calculando' } }, MOTIVO_CALCULANDO_IVA],
  ['el cálculo del IVA fallado', { totalConIva: { estado: 'error', sinSenal: false } }, ERROR_IVA],
]

describe('S13 b: sin nada para mandar no nace una clave', () => {
  it.each(NO_SE_MANDA)('%s: no se manda, se dice por qué y no queda una clave en el teléfono', async (_caso, extra, motivo) => {
    const venta = abrir()
    await venta.confirmar(extra)
    expect(altas()).toEqual([])
    expect(venta.error()).toMatch(motivo)
    expect(enDisco()).toBe('')
  })

  it.each(NO_SE_MANDA)('%s, con un intento anterior sin respuesta: su clave queda y es la que se manda después', async (_caso, extra) => {
    respuestas = [sinRespuesta, grabada]
    const venta = abrir()
    await venta.confirmar()
    const { claveIdempotencia } = altas()[0]
    await venta.confirmar(extra)
    expect(altas()).toHaveLength(1)
    expect(enDisco()).toContain(claveIdempotencia)
    await venta.confirmar()
    expect(altas()[1].claveIdempotencia).toBe(claveIdempotencia)
  })

  it('corregida, la clave ya está en el teléfono cuando sale el pedido', async () => {
    const venta = abrir()
    await venta.confirmar({ cantidad: 0 })
    await venta.confirmar({ cantidad: 5 })
    expect(altas()).toEqual([expect.objectContaining({ claveIdempotencia: expect.stringMatching(/^mobile-/), items: [expect.objectContaining({ cantidad: 5 })] })])
    expect(enDiscoAlSalir[0]).toContain(altas()[0].claveIdempotencia)
  })
})

describe('S13 c: el aviso de que se grabó con lo de antes', () => {
  it.each([
    ['sin respuesta', sinRespuesta],
    ['rechazado', () => Promise.reject(new ApiError(400, 'Dato inválido'))],
  ])('la app se cerró y el primer intento al volver quedó %s: el segundo lo sigue avisando', async (_caso, primeroAlVolver) => {
    respuestas = [sinRespuesta, primeroAlVolver, repetida]
    const antes = abrir()
    await antes.confirmar({ cantidad: 2 })
    antes.cerrar()

    const vuelta = abrir()
    await vuelta.confirmar({ cantidad: 7 })
    await vuelta.confirmar({ cantidad: 7 })
    expect(altas().map((a) => a.items[0].cantidad)).toEqual([2, 7, 7])
    expect(new Set(altas().map((a) => a.claveIdempotencia)).size).toBe(1)
    expect(loQueLee()).toBe(CON_LO_DE_ANTES)
    expect(enDisco()).toBe('')
  })

  it('la clave nació en esta pantalla y se mandó siempre lo mismo: solo dice que ya estaba grabado', async () => {
    respuestas = [sinRespuesta, sinRespuesta, repetida]
    const venta = abrir()
    await venta.confirmar()
    await venta.confirmar()
    await venta.confirmar()
    expect(new Set(altas().map((a) => a.claveIdempotencia)).size).toBe(1)
    expect(loQueLee()).toBe(YA_GRABADO)
  })

  it('una venta inválida antes del primer envío no cuenta como de antes', async () => {
    respuestas = [sinRespuesta, repetida]
    const venta = abrir()
    await venta.confirmar({ cantidad: 0 })
    await venta.confirmar()
    await venta.confirmar()
    expect(loQueLee()).toBe(YA_GRABADO)
  })
})
