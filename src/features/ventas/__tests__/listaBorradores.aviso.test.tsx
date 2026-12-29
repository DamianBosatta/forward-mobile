/** Descartar un borrador de venta se confirma en la ventana de la app (inventario, fila 28). */
import React from 'react'
import { Alert } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AnfitrionDeAvisos, asentar, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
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
/** Mismo cliente y mismas líneas: su aviso dice lo mismo que el de `borrador`. */
const gemelo = { ...borrador, id: 'b2', totalAmount: 999 } as BorradorVenta
const onSeguir = jest.fn()

/** Toca Descartar en cada borrador, sin que nada se redibuje entre un toque y otro. */
function pedirDescarte(borradores = [borrador], orden = borradores.map((_, i) => i)) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } })
  render(
    <AnfitrionDeAvisos>
      <QueryClientProvider client={qc}><ListaBorradores borradores={borradores} cargando={false} error={false} onSeguir={onSeguir} /></QueryClientProvider>
    </AnfitrionDeAvisos>,
  )
  const filas = screen.getAllByRole('button', { name: 'Descartar' })
  expect(filas).toHaveLength(borradores.length)
  act(() => { for (const i of orden) fireEvent.press(filas[i]) })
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

  it('dos borradores con el mismo texto tocados seguidos: una sola ventana, y descarta el último tocado', async () => {
    pedirDescarte([borrador, gemelo])
    expect(ventana().getAllByText(TITULO)).toHaveLength(1)
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    tocarBoton('Descartar')
    await asentar()
    pasarPausa()
    expect(mockPost.mock.calls.map(([url]) => url)).toEqual(['/api/v1/Ventas/b2/descartar-borrador'])
    expect(botonesDelAviso()).toEqual([])
  })

  it.each([
    ['b1, b2', [0, 1], 'b2', 0, 'b1'],
    ['b2, b1', [1, 0], 'b1', 1, 'b2'],
  ] as const)('tocados %s: descarta solo el último y el otro se puede volver a pedir', async (_orden, orden, ultimo, fila, otro) => {
    const url = (id: string) => `/api/v1/Ventas/${id}/descartar-borrador`
    pedirDescarte([borrador, gemelo], [...orden])
    expect(ventana().getAllByText(TITULO)).toHaveLength(1)
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    tocarBoton('Descartar')
    await asentar()
    pasarPausa()
    expect(mockPost.mock.calls.map(([u]) => u)).toEqual([url(ultimo)])
    expect(botonesDelAviso()).toEqual([])
    fireEvent.press(screen.getAllByRole('button', { name: 'Descartar' })[fila])
    tocarBoton('Descartar')
    await asentar()
    expect(mockPost.mock.calls.map(([u]) => u)).toEqual([url(ultimo), url(otro)])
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

  it('dos borradores con el mismo texto son dos avisos del sistema, cada uno descarta el suyo', async () => {
    pedirDescarte([borrador, gemelo])
    const llamadas = (Alert.alert as jest.Mock).mock.calls
    expect(llamadas).toHaveLength(2)
    for (const llamada of llamadas) {
      await act(async () => { llamada[2][1].onPress() })
      await asentar()
    }
    expect(mockPost.mock.calls.map(([url]) => url)).toEqual(['/api/v1/Ventas/b1/descartar-borrador', '/api/v1/Ventas/b2/descartar-borrador'])
  })
})
