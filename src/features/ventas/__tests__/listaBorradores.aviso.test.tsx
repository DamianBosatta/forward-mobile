/** Descartar un borrador de venta se confirma en la ventana de la app (inventario, fila 28). */
import React from 'react'
import { Alert } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import type { BorradorVenta } from '@/libs/api-client/ventas'
import { ListaBorradores } from '../components/ListaBorradores'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: (...a: unknown[]) => mockPost(...a) }, API_URL: 'x' }))

const TITULO = '¿Descartar este borrador?'
const MENSAJE = 'Se va a descartar la venta en curso con Dietética Sol (4 líneas). No se puede deshacer.'
const borrador = {
  id: 'b1', version: 1, clienteId: 'c', clienteNombre: 'Dietética Sol', depositoId: 'd',
  fechaModificacion: new Date().toISOString(), cantidadLineas: 4,
} as BorradorVenta
const onSeguir = jest.fn()
const asentar = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })

function pedirDescarte() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } })
  render(
    <AnfitrionDeAvisos>
      <QueryClientProvider client={qc}><ListaBorradores borradores={[borrador]} cargando={false} error={false} onSeguir={onSeguir} /></QueryClientProvider>
    </AnfitrionDeAvisos>,
  )
  fireEvent.press(screen.getByRole('button', { name: 'Descartar' }))
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockPost.mockReset().mockResolvedValue(true)
  onSeguir.mockReset()
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('descartar un borrador de venta en Android', () => {
  enPlataforma('android')

  it('confirma en la ventana de la app y el atrás no la cierra', async () => {
    pedirDescarte()
    expect(ventana().getByText(TITULO)).toBeTruthy()
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Volver'])
    expect(Alert.alert).not.toHaveBeenCalled()
    atrasDeAndroid()
    await asentar()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Volver'])
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('«Descartar» descarta una vez en el servidor', async () => {
    pedirDescarte()
    tocarBoton('Descartar')
    await asentar()
    pasarPausa()
    expect(mockPost.mock.calls).toEqual([['/api/v1/Ventas/b1/descartar-borrador', { claveIdempotencia: expect.stringMatching(/^mobile-./) }]])
    expect(onSeguir).not.toHaveBeenCalled()
    expect(botonesDelAviso()).toEqual([])
  })

  it('«Volver» no descarta', async () => {
    pedirDescarte()
    tocarBoton('Volver')
    await asentar()
    pasarPausa()
    expect(mockPost).not.toHaveBeenCalled()
    expect(onSeguir).not.toHaveBeenCalled()
    expect(botonesDelAviso()).toEqual([])
  })
})

describe('descartar un borrador de venta en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos, sin ventana de la app', () => {
    pedirDescarte()
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([[TITULO, MENSAJE, [
      { text: 'Volver', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: expect.any(Function) },
    ]]])
    expect(botonesDelAviso()).toEqual([])
  })
})
