/** «Retomar borrador» pregunta en la ventana de la app (inventario, fila 29). */
import React from 'react'
import { Alert, Text } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { ListaVentasNueva } from '../components/ListaVentasNueva'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({ api: { get: (...a: unknown[]) => mockGet(...a) }, API_URL: 'x' }))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }) }))

const BOTONES = ['Como presupuesto', 'Como pedido', 'Cancelar']
/** Sin `tipoOperacion`: un servidor anterior no lo manda y la app pregunta. */
const borrador = { id: 'b1', version: 1, clienteId: 'c', clienteNombre: 'Almacén Luis', depositoId: 'd', fechaModificacion: new Date().toISOString(), cantidadLineas: 3 }
/** Lo que devuelve «mis borradores»; el resto de las consultas no cambia. */
let misBorradores = [borrador]

/** Toca cada borrador de la lista, sin que nada se redibuje entre un toque y otro. */
async function tocarElBorrador(cuantos = 1) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  render(<AnfitrionDeAvisos><QueryClientProvider client={qc}><ListaVentasNueva detalle={(id) => <Text>{id}</Text>} /></QueryClientProvider></AnfitrionDeAvisos>)
  fireEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
  const filas = await screen.findAllByRole('button', { name: /Almacén Luis/ })
  expect(filas).toHaveLength(cuantos)
  act(() => { for (const fila of filas) fireEvent.press(fila) })
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  misBorradores = [borrador]
  mockPush.mockReset()
  mockGet.mockReset().mockImplementation((url: string) => Promise.resolve(url.includes('borradores/mios')
    ? misBorradores
    : { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 1, hasNextPage: false }))
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('retomar un borrador en Android', () => {
  enPlataforma('android')

  it('pregunta en la ventana de la app con sus tres botones y el atrás no la cierra', async () => {
    await tocarElBorrador()
    expect(ventana().getByText('Retomar borrador')).toBeTruthy()
    expect(ventana().getByText('Almacén Luis')).toBeTruthy()
    expect(botonesDelAviso()).toEqual(BOTONES)
    expect(Alert.alert).not.toHaveBeenCalled()
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(BOTONES)
    expect(mockPush).not.toHaveBeenCalled()
  })

  it.each([
    ['Cancelar', []],
    ['Como presupuesto', [['/(tabs)/ventas/nueva?borrador=b1&tipo=Presupuesto']]],
    ['Como pedido', [['/(tabs)/ventas/nueva?borrador=b1&tipo=Pedido']]],
  ])('«%s» hace solo lo suyo', async (boton, navegaciones) => {
    await tocarElBorrador()
    tocarBoton(boton)
    pasarPausa()
    expect(mockPush.mock.calls).toEqual(navegaciones)
    expect(botonesDelAviso()).toEqual([])
  })

  it('dos borradores del mismo cliente tocados seguidos: una sola ventana, y retoma el último tocado', async () => {
    misBorradores = [borrador, { ...borrador, id: 'b2' }]
    await tocarElBorrador(2)
    expect(ventana().getAllByText('Retomar borrador')).toHaveLength(1)
    tocarBoton('Como pedido')
    pasarPausa()
    expect(mockPush.mock.calls).toEqual([['/(tabs)/ventas/nueva?borrador=b2&tipo=Pedido']])
    expect(botonesDelAviso()).toEqual([])
  })
})

describe('retomar un borrador en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos, sin ventana de la app', async () => {
    await tocarElBorrador()
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([['Retomar borrador', 'Almacén Luis', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Como presupuesto', onPress: expect.any(Function) },
      { text: 'Como pedido', onPress: expect.any(Function) },
    ]]])
    expect(botonesDelAviso()).toEqual([])
  })
})
