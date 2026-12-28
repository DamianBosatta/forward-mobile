/** Los avisos de las acciones de la venta salen en la ventana de la app (inventario, filas 22 a 27). */
import React from 'react'
import { Alert } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AnfitrionDeAvisos, asentar, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { ApiError } from '@/core/api/client'
import { AccionesDeVenta, BarraDeLaVenta } from '../components/AccionesDeVenta'
import type { AccionesDeVenta as Acciones } from '../lib/accionesVenta'
import type { VentaDetalleDto } from '@/libs/api-client/types'

const mockPush = jest.fn()
const mockConvertir = jest.fn()
const mockReabrir = jest.fn()
const mockShare = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }))
jest.mock('@/libs/api-client/ventas', () => ({
  ...jest.requireActual('@/libs/api-client/ventas'),
  useConvertirPresupuesto: () => ({ mutateAsync: mockConvertir, isPending: false }),
  useAnularVenta: () => ({ mutateAsync: jest.fn(), isPending: false }),
}))
jest.mock('../hooks/useReabrirPresupuesto', () => ({ useReabrirPresupuesto: () => ({ mutateAsync: mockReabrir, isPending: false }) }))
const mockExigirJornada = jest.fn()
jest.mock('@/features/jornada/lib/exigirJornada', () => ({ exigirJornada: () => mockExigirJornada() }))
jest.mock('@/features/pedidos/lib/sharePdf', () => ({ sharePdf: (...a: unknown[]) => mockShare(...a) }))

const venta = { venta: { id: 77, version: 1, tipoOperacion: 'Presupuesto', codigoPedido: 'P-1', totalAmount: 100, totalCurrency: 'ARS' } } as unknown as VentaDetalleDto
const CONVERTIR = '¿Convertir este presupuesto en pedido? Se reserva el stock y, si algún precio quedó por debajo del mínimo, va a necesitar autorización.'
const LISTO = 'El presupuesto pasó a pedido. Si algo necesita autorización, queda por autorizar.'
const DIRECCION = 'La dirección de entrega no es de este cliente o está dada de baja. Elegí otra.'
const sinDireccion = () => new ApiError(422, DIRECCION, undefined, 'VentaDireccionEntregaNoValida')


const acciones = (o: Record<string, unknown>) => ({ anular: { visible: false }, ...o }) as unknown as Acciones
function pantalla(o: Record<string, unknown> = { pasarAPedido: true }) {
  render(<AnfitrionDeAvisos><AccionesDeVenta venta={venta} acciones={acciones(o)} onAnulada={jest.fn()} /></AnfitrionDeAvisos>)
}
const barra = () => render(<AnfitrionDeAvisos><BarraDeLaVenta venta={venta} acciones={acciones({ cobrar: false })} conSaldo={false} onCobrar={jest.fn()} /></AnfitrionDeAvisos>)
const tocar = (nombre: string) => fireEvent.press(screen.getByRole('button', { name: nombre }))

/** Confirma «Pasar a pedido» y deja que responda el servidor; el aviso que sigue espera la pausa. */
async function convertir() {
  pantalla()
  tocar('Pasar a pedido')
  tocarBoton('Pasar a pedido')
  await asentar()
}

function esperaVentana(titulo: string, mensaje: string, botones: string[]) {
  // El título puede repetirse en un botón («Pasar a pedido»).
  expect(ventana().getAllByText(titulo)).toHaveLength(botones.includes(titulo) ? 2 : 1)
  expect(ventana().getByText(mensaje)).toBeTruthy()
  expect(botonesDelAviso()).toEqual(botones)
  expect(Alert.alert).not.toHaveBeenCalled()
}
/** El aviso no es cancelable: el atrás de Android lo deja como estaba. */
function atrasNoCierra(botones: string[]) {
  atrasDeAndroid()
  pasarPausa()
  expect(botonesDelAviso()).toEqual(botones)
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockPush.mockReset()
  mockConvertir.mockReset().mockResolvedValue(undefined)
  mockReabrir.mockReset()
  mockShare.mockReset()
  mockExigirJornada.mockReset().mockReturnValue(true)
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('avisos de las acciones de la venta en Android', () => {
  enPlataforma('android')

  const PREGUNTA = ['Pasar a pedido', 'Cancelar']

  it('«Pasar a pedido» pregunta en la ventana de la app y el atrás no la cierra', () => {
    pantalla()
    tocar('Pasar a pedido')
    esperaVentana('Pasar a pedido', CONVERTIR, PREGUNTA)
    atrasNoCierra(PREGUNTA)
    expect(mockConvertir).not.toHaveBeenCalled()
  })

  it('fila 22: sin la jornada iniciada no hay pregunta', async () => {
    mockExigirJornada.mockReturnValue(false)
    pantalla()
    tocar('Pasar a pedido')
    await asentar()
    pasarPausa()
    expect(mockExigirJornada).toHaveBeenCalledTimes(1)
    expect(botonesDelAviso()).toEqual([])
    expect(Alert.alert).not.toHaveBeenCalled()
    expect(mockConvertir).not.toHaveBeenCalled()
  })

  it('«Cancelar» no convierte', async () => {
    pantalla()
    tocar('Pasar a pedido')
    tocarBoton('Cancelar')
    await asentar()
    pasarPausa()
    expect(mockConvertir).not.toHaveBeenCalled()
    expect(botonesDelAviso()).toEqual([])
  })

  it('confirmar convierte una vez y después de la pausa avisa «Listo»', async () => {
    await convertir()
    expect(mockConvertir).toHaveBeenCalledTimes(1)
    expect(mockConvertir).toHaveBeenCalledWith(expect.objectContaining({ id: 77, version: 1 }))
    expect(botonesDelAviso()).toEqual([])
    pasarPausa()
    esperaVentana('Listo', LISTO, ['OK'])
    atrasNoCierra(['OK'])
    tocarBoton('OK')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(mockConvertir).toHaveBeenCalledTimes(1)
    expect(mockPush).not.toHaveBeenCalled()
  })

  const OTRA = ['Elegir otra dirección', 'Cancelar']

  it.each([
    ['Cancelar', []],
    ['Elegir otra dirección', [['/(tabs)/ventas/nueva?editar=77']]],
  ])('con la dirección dada de baja, «%s» hace solo lo suyo', async (boton, navegaciones) => {
    mockConvertir.mockRejectedValue(sinDireccion())
    await convertir()
    expect(botonesDelAviso()).toEqual([])
    pasarPausa()
    esperaVentana('No se pudo pasar a pedido', DIRECCION, OTRA)
    atrasNoCierra(OTRA)
    expect(mockPush).not.toHaveBeenCalled()
    tocarBoton(boton)
    pasarPausa()
    expect(mockPush.mock.calls).toEqual(navegaciones)
    expect(botonesDelAviso()).toEqual([])
    expect(mockConvertir).toHaveBeenCalledTimes(1)
  })

  it('otro rechazo al convertir muestra el mensaje del servidor', async () => {
    mockConvertir.mockRejectedValue(new ApiError(409, 'El presupuesto ya cambió.'))
    await convertir()
    expect(botonesDelAviso()).toEqual([])
    pasarPausa()
    esperaVentana('No se pudo pasar a pedido', 'El presupuesto ya cambió.', ['OK'])
    atrasNoCierra(['OK'])
    tocarBoton('OK')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(mockConvertir).toHaveBeenCalledTimes(1)
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('si no se puede reabrir, lo dice en la ventana de la app', async () => {
    mockReabrir.mockRejectedValue(new ApiError(409, 'El presupuesto no está vencido.'))
    pantalla({ reabrir: true })
    tocar('Reabrir')
    await asentar()
    esperaVentana('No se pudo reabrir', 'El presupuesto no está vencido.', ['OK'])
    atrasNoCierra(['OK'])
    tocarBoton('OK')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(mockReabrir).toHaveBeenCalledTimes(1)
  })

  it('si no se puede compartir el PDF, lo dice en la ventana de la app', async () => {
    mockShare.mockResolvedValue({ ok: false, reason: 'network', message: 'La descarga tardó demasiado. Probá de nuevo.' })
    barra()
    tocar('PDF')
    await asentar()
    esperaVentana('No se pudo compartir el PDF', 'La descarga tardó demasiado. Probá de nuevo.', ['OK'])
    atrasNoCierra(['OK'])
    tocarBoton('OK')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(mockShare).toHaveBeenCalledTimes(1)
  })
})

describe('avisos de las acciones de la venta en iPhone', () => {
  enPlataforma('ios')

  const nativo = () => (Alert.alert as jest.Mock).mock.calls
  const botonNativo = async (llamada: number, texto: string) => {
    await act(async () => { nativo()[llamada][2].find((b: { text: string }) => b.text === texto).onPress() })
    await asentar()
  }
  const PREGUNTA_NATIVA = ['Pasar a pedido', CONVERTIR, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Pasar a pedido', onPress: expect.any(Function) },
  ]]

  it.each([
    ['Listo', () => mockConvertir.mockResolvedValue(undefined), ['Listo', LISTO]],
    ['otro rechazo', () => mockConvertir.mockRejectedValue(new ApiError(409, 'Ya cambió.')), ['No se pudo pasar a pedido', 'Ya cambió.']],
    ['dirección de baja', () => mockConvertir.mockRejectedValue(sinDireccion()), ['No se pudo pasar a pedido', DIRECCION, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Elegir otra dirección', onPress: expect.any(Function) },
    ]]],
  ])('la pregunta y «%s» usan el aviso nativo con los mismos argumentos', async (_caso, preparar, segundo) => {
    preparar()
    pantalla()
    tocar('Pasar a pedido')
    await botonNativo(0, 'Pasar a pedido')
    expect(nativo()).toEqual([PREGUNTA_NATIVA, segundo])
    expect(botonesDelAviso()).toEqual([])
  })

  it('«No se pudo reabrir» usa el aviso nativo', async () => {
    mockReabrir.mockRejectedValue(new ApiError(409, 'No está vencido.'))
    pantalla({ reabrir: true })
    tocar('Reabrir')
    await asentar()
    expect(nativo()).toEqual([['No se pudo reabrir', 'No está vencido.']])
  })

  it('«No se pudo compartir el PDF» usa el aviso nativo', async () => {
    mockShare.mockResolvedValue({ ok: false, reason: 'network', message: 'Sin conexión.' })
    barra()
    tocar('PDF')
    await asentar()
    expect(nativo()).toEqual([['No se pudo compartir el PDF', 'Sin conexión.']])
  })
})
