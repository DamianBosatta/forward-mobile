/** Los avisos de lo que se hace con una venta guardada salen en la ventana de la app (inventario, filas 11 a 17). */
import React from 'react'
import { Alert } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { AccionesVenta } from '../components/AccionesVenta'

const mockGet = jest.fn()
const mockPost = jest.fn()
const mockPut = jest.fn()
const mockDelete = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'https://api',
  api: {
    get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a),
    put: (...a: unknown[]) => mockPut(...a), delete: (...a: unknown[]) => mockDelete(...a),
  },
}))
const mockShare = jest.fn()
jest.mock('@/features/pedidos/lib/sharePdf', () => ({ sharePdf: (...a: unknown[]) => mockShare(...a) }))
const mockExigirJornada = jest.fn()
jest.mock('@/features/jornada/lib/exigirJornada', () => ({ exigirJornada: () => mockExigirJornada() }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }) }))

const { ApiError } = jest.requireActual('@/core/api/client')

const PEDIDO = { id: 'v9', codigoPedido: 'A00419', clienteId: 'c7', estado: 9, tipoOperacion: 2, version: 3 }
const PRESUPUESTO = { ...PEDIDO, codigoPedido: null, estado: 1, tipoOperacion: 1 }
const CONVERTIR = ['¿Convertir en pedido?', 'Pasa a pedido y reserva stock. Si algo necesita autorización, queda por autorizar.'] as const

function montar(venta: object = PEDIDO) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <AnfitrionDeAvisos>
      <QueryClientProvider client={qc}><AccionesVenta venta={{ venta, detalles: [], bultos: [] } as never} rotulo="Tarantino 1898" /></QueryClientProvider>
    </AnfitrionDeAvisos>,
  )
}
/** Deja correr las promesas sin llegar a la pausa entre un aviso y el siguiente. */
const asentar = () => act(async () => { await jest.advanceTimersByTimeAsync(10) })
const tocar = async (nombre: string) => {
  fireEvent.press(screen.getAllByRole('button', { name: nombre }).at(-1)!)
  await asentar()
}
const enLaVentana = (titulo: string, mensaje: string, botones: string[]) => {
  expect(ventana().getByText(titulo)).toBeTruthy()
  expect(ventana().getByText(mensaje)).toBeTruthy()
  expect(botonesDelAviso()).toEqual(botones)
  expect(Alert.alert).not.toHaveBeenCalled()
}
/** Un aviso con «OK» solo: atrás no lo cierra, «OK» sí, y no hace nada más. */
function soloSeCierra() {
  const antes = [mockGet, mockPost, mockPut, mockDelete, mockShare].map((m) => m.mock.calls.length)
  atrasDeAndroid()
  pasarPausa()
  expect(botonesDelAviso()).toEqual(['OK'])
  tocarBoton('OK')
  pasarPausa()
  expect(botonesDelAviso()).toEqual([])
  expect([mockGet, mockPost, mockPut, mockDelete, mockShare].map((m) => m.mock.calls.length)).toEqual(antes)
}
/** El presupuesto queda como `estado` después de convertirlo. */
const convertidoQueda = (estado: number, motivo = 0) => {
  mockPut.mockResolvedValue(true)
  mockGet.mockResolvedValue({ venta: { ...PEDIDO, estado, motivoPendienteAutorizacion: motivo }, detalles: [], bultos: [] })
}
const convertir = async () => {
  montar(PRESUPUESTO)
  await tocar('Convertir en pedido')
  tocarBoton('Convertir')
  await asentar()
  // El resultado espera a que pase la pausa: la ventana todavía no está.
  expect(botonesDelAviso()).toEqual([])
  pasarPausa()
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  for (const m of [mockGet, mockPost, mockPut, mockDelete, mockShare]) m.mockReset()
  mockExigirJornada.mockReset().mockReturnValue(true)
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [{ module: 'MOD_VENTAS', canRead: true, canUpdate: true, canDelete: true }] } as never })
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('avisos de una venta guardada en Android', () => {
  enPlataforma('android')

  it('fila 11: si no se pudo compartir el PDF lo dice en la ventana y «OK» solo cierra', async () => {
    mockShare.mockResolvedValue({ ok: false, message: 'No se pudo conectar al servidor.' })
    montar()
    await tocar('Compartir PDF con el cliente')
    enLaVentana('No se pudo compartir el PDF', 'No se pudo conectar al servidor.', ['OK'])
    soloSeCierra()
  })

  it('fila 12: pregunta antes de convertir; atrás no la cierra y «Cancelar» no convierte', async () => {
    montar(PRESUPUESTO)
    await tocar('Convertir en pedido')
    enLaVentana(...CONVERTIR, ['Convertir', 'Cancelar'])
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['Convertir', 'Cancelar'])
    tocarBoton('Cancelar')
    await asentar()
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(mockPut).not.toHaveBeenCalled()
  })

  it('fila 12: sin la jornada iniciada no hay pregunta', async () => {
    mockExigirJornada.mockReturnValue(false)
    montar(PRESUPUESTO)
    await tocar('Convertir en pedido')
    expect(mockExigirJornada).toHaveBeenCalledTimes(1)
    expect(botonesDelAviso()).toEqual([])
    expect(Alert.alert).not.toHaveBeenCalled()
    expect(mockPut).not.toHaveBeenCalled()
  })

  it.each([
    [16, 'Porque el cliente tiene deuda de más de 30 días. Te avisamos cuando lo resuelvan.'],
    [0, 'Te avisamos cuando lo resuelvan.'],
  ])('fila 13: «Convertir» convierte una vez y, si quedó por autorizar (motivo %i), lo dice después de la pausa', async (motivo, mensaje) => {
    convertidoQueda(9, motivo)
    await convertir()
    enLaVentana('Quedó por autorizar', mensaje, ['OK'])
    expect(mockPut).toHaveBeenCalledTimes(1)
    soloSeCierra()
  })

  it('fila 14: si pasó a pedido lo dice después de la pausa', async () => {
    convertidoQueda(2)
    await convertir()
    enLaVentana('Ahora es un pedido', 'El presupuesto pasó a pedido.', ['OK'])
    expect(mockPut).toHaveBeenCalledTimes(1)
    soloSeCierra()
  })

  it('fila 15: si no se pudo convertir muestra lo que dijo el servidor', async () => {
    mockPut.mockRejectedValue(new ApiError(400, 'El presupuesto venció.'))
    await convertir()
    enLaVentana('No se pudo convertir', 'El presupuesto venció.', ['OK'])
    expect(mockPut).toHaveBeenCalledTimes(1)
    soloSeCierra()
  })

  it('fila 16: al anular se cierra la hoja y el aviso sale igual', async () => {
    mockDelete.mockResolvedValue(undefined)
    montar()
    await tocar('Anular')
    fireEvent.changeText(screen.getByLabelText('Motivo'), 'Lo canceló el cliente')
    await tocar('Anular')
    expect(screen.queryByLabelText('Motivo')).toBeNull()
    enLaVentana('Venta anulada', 'Pedido A00419 quedó anulado.', ['OK'])
    expect(mockDelete).toHaveBeenCalledTimes(1)
    soloSeCierra()
  })

  it('fila 17: al agendar se cierra la hoja y el aviso sale igual', async () => {
    mockPost.mockResolvedValue('e1')
    montar()
    await tocar('Agendar')
    await tocar('Agendar')
    expect(screen.queryByLabelText('Recordatorio')).toBeNull()
    enLaVentana('Agendado', 'Quedó en tu calendario.', ['OK'])
    expect(mockPost).toHaveBeenCalledTimes(1)
    soloSeCierra()
  })
})

describe('avisos de una venta guardada en iPhone', () => {
  enPlataforma('ios')

  const nativo = () => (Alert.alert as jest.Mock).mock.calls

  it('fila 11: el fallo al compartir el PDF sale en el aviso del sistema', async () => {
    mockShare.mockResolvedValue({ ok: false, message: 'No se pudo conectar al servidor.' })
    montar()
    await tocar('Compartir PDF con el cliente')
    expect(nativo()).toEqual([['No se pudo compartir el PDF', 'No se pudo conectar al servidor.']])
    expect(botonesDelAviso()).toEqual([])
  })

  it.each([
    [16, 'Porque el cliente tiene deuda de más de 30 días. Te avisamos cuando lo resuelvan.'],
    [0, 'Te avisamos cuando lo resuelvan.'],
  ])('fila 13: «Quedó por autorizar» (motivo %i) sale en el aviso del sistema', async (motivo, mensaje) => {
    convertidoQueda(9, motivo)
    montar(PRESUPUESTO)
    await tocar('Convertir en pedido')
    act(() => { nativo()[0][2][1].onPress() })
    await asentar()
    expect(nativo().slice(1)).toEqual([['Quedó por autorizar', mensaje]])
    expect(botonesDelAviso()).toEqual([])
  })

  it('fila 17: «Agendado» sale en el aviso del sistema', async () => {
    mockPost.mockResolvedValue('e1')
    montar()
    await tocar('Agendar')
    await tocar('Agendar')
    expect(nativo()).toEqual([['Agendado', 'Quedó en tu calendario.']])
    expect(botonesDelAviso()).toEqual([])
  })

  it('filas 12 y 14: la pregunta y el resultado son los del sistema', async () => {
    convertidoQueda(2)
    montar(PRESUPUESTO)
    await tocar('Convertir en pedido')
    expect(nativo()).toEqual([[...CONVERTIR, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Convertir', onPress: expect.any(Function) }]]])
    act(() => { nativo()[0][2][1].onPress() })
    await asentar()
    expect(nativo()[1]).toEqual(['Ahora es un pedido', 'El presupuesto pasó a pedido.'])
    expect(botonesDelAviso()).toEqual([])
  })

  it('fila 15: el fallo al convertir sale en el aviso del sistema', async () => {
    mockPut.mockRejectedValue(new ApiError(400, 'El presupuesto venció.'))
    montar(PRESUPUESTO)
    await tocar('Convertir en pedido')
    act(() => { nativo()[0][2][1].onPress() })
    await asentar()
    expect(nativo()[1]).toEqual(['No se pudo convertir', 'El presupuesto venció.'])
    expect(botonesDelAviso()).toEqual([])
  })

  it('fila 16: «Venta anulada» sale en el aviso del sistema', async () => {
    mockDelete.mockResolvedValue(undefined)
    montar()
    await tocar('Anular')
    fireEvent.changeText(screen.getByLabelText('Motivo'), 'Lo canceló el cliente')
    await tocar('Anular')
    expect(nativo()).toEqual([['Venta anulada', 'Pedido A00419 quedó anulado.']])
    expect(botonesDelAviso()).toEqual([])
  })
})
