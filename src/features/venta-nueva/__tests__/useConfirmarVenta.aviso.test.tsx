/** «Sin señal» sale en la ventana de la app y sigue ahí cuando la pantalla de la venta ya se fue (inventario, fila 20). */
import React, { useState } from 'react'
import { Alert, Pressable, Text } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { leerCola } from '@/features/venta-sin-senal/lib/cola'
import { METODO_ENTREGA } from '@/features/ventas/lib/venta-form-retiro'
import { useConfirmarVenta } from '../hooks/useConfirmarVenta'
import { producto } from '../__testing__/producto'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), put: jest.fn(), post: (...a: unknown[]) => mockPost(...a) },
}))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: mockReplace }) }))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))

const TITULO = 'Sin respuesta del servidor'
const MENSAJE = 'La venta queda en el teléfono y se manda sola apenas se pueda. La ves en Pendientes.'
const borrador = { borrador: null, cerrar: jest.fn(), descartar: jest.fn(), descartarSinEsperar: jest.fn(), paraLaCola: () => ({}), flush: jest.fn() }
const alGuardar = jest.fn()

function Venta() {
  const { confirmar } = useConfirmarVenta({
    clienteId: 'c1', esPedido: true, descuentoGeneral: 0, borrador: borrador as never, alGuardar,
    lineas: [{ productoId: 'p1', producto: producto({ disponible: 10 }), cantidad: 2, descuentoPct: 0 }],
    cabecera: { metodoEntrega: METODO_ENTREGA.Logistica, fecha: '2026-12-15', flete: 0, observaciones: '' },
  })
  return <Pressable accessibilityRole="button" onPress={() => void confirmar()}><Text>Confirmar venta</Text></Pressable>
}

/** La pantalla se desmonta al navegar, como con el `router.replace` de verdad; el anfitrión queda. */
function App() {
  const [enLaVenta, setEnLaVenta] = useState(true)
  mockReplace.mockImplementation(() => setEnLaVenta(false))
  return <AnfitrionDeAvisos>{enLaVenta ? <Venta /> : null}</AnfitrionDeAvisos>
}

async function confirmarSinSenal() {
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>)
  fireEvent.press(screen.getByRole('button', { name: 'Confirmar venta' }))
  await act(async () => { await jest.advanceTimersByTimeAsync(10) })
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  storage.clearAll()
  mockReplace.mockReset()
  alGuardar.mockClear()
  mockPost.mockReset().mockRejectedValue(new TypeError('Network request failed'))
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [] } as never })
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('confirmar una venta sin señal en Android', () => {
  enPlataforma('android')

  it('avisa en la ventana, navega sin esperar y el aviso sigue en la pantalla siguiente', async () => {
    await confirmarSinSenal()
    expect(mockReplace.mock.calls).toEqual([['/(tabs)/ventas']])
    expect(screen.queryByRole('button', { name: 'Confirmar venta' })).toBeNull()
    expect(ventana().getByText(TITULO)).toBeTruthy()
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['OK'])
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it('atrás no la cierra y «OK» solo cierra', async () => {
    await confirmarSinSenal()
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['OK'])
    tocarBoton('OK')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(mockReplace).toHaveBeenCalledTimes(1)
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(alGuardar).toHaveBeenCalledTimes(1)
    expect(leerCola('u1')).toHaveLength(1)
  })
})

describe('confirmar una venta sin señal en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso del sistema con los mismos argumentos', async () => {
    await confirmarSinSenal()
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([[TITULO, MENSAJE]])
    expect(botonesDelAviso()).toEqual([])
    expect(mockReplace).toHaveBeenCalledTimes(1)
  })
})
