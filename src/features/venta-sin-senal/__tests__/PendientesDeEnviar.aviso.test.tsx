/** «¿Descartar esta venta?» sale en la ventana de la app (inventario, fila 21). */
import React from 'react'
import { Alert } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { DEPOSITO_CENTRAL_ID } from '@/core/constants/depositos'
import { PendientesDeEnviar } from '../components/PendientesDeEnviar'
import { cambiarEstado, encolarVenta, leerCola } from '../lib/cola'

const mockDisco = new Map<string, string>()
jest.mock('@/core/utils/storage', () => ({
  storage: {
    set: (k: string, v: string) => mockDisco.set(k, v),
    getString: (k: string) => mockDisco.get(k),
    remove: (k: string) => mockDisco.delete(k),
  },
  zustandStorage: { setItem: () => undefined, getItem: () => null, removeItem: () => undefined },
}))
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }))
jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn(async () => ({ items: [], hasNextPage: false })) } }))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false, veCantidades: () => true },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))

const TITULO = '¿Descartar esta venta?'
const MENSAJE = 'Se borra solo de este teléfono. Si el servidor no la tiene, no queda registrada: avisale a la oficina.'

function encolar(clave: string, razonSocial: string) {
  const v = encolarVenta('u1', {
    alta: {
      clienteId: `c-${clave}`, depositoId: DEPOSITO_CENTRAL_ID, tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false,
      descuentoGeneral: 0, items: [{ productoId: 'p1', cantidad: 6, descuentoPorcentaje: 0 }], claveIdempotencia: clave,
    },
    cliente: { razonSocial } as never, visto: { total: 600, precios: { p1: 100 } },
  })
  cambiarEstado('u1', v.clave, { tipo: 'revisar', mensaje: 'El servidor la rechazó.' })
}
const claves = () => leerCola('u1').map((v) => v.clave)
const montar = () => render(<AnfitrionDeAvisos><QueryClientProvider client={new QueryClient()}><PendientesDeEnviar /></QueryClientProvider></AnfitrionDeAvisos>)

function pedirDescartar() {
  encolar('mobile-p1', 'Almacén Luis')
  montar()
  fireEvent.press(screen.getByText('Descartar'))
}

/** Dos ventas en la cola y Descartar en las dos, en ese orden, sin que nada se redibuje entre un toque y otro. */
function pedirLasDos(orden: readonly number[]) {
  encolar('k-A', 'Almacén Luis')
  encolar('k-B', 'Kiosco Beto')
  expect(claves()).toEqual(['k-A', 'k-B'])
  montar()
  const filas = screen.getAllByText('Descartar')
  expect(filas).toHaveLength(2)
  act(() => { for (const i of orden) fireEvent.press(filas[i]) })
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockDisco.clear()
  useAuthStore.setState({ user: { id: 'u1' } as never })
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('descartar una venta pendiente en Android', () => {
  enPlataforma('android')

  it('pregunta en la ventana de la app y atrás no la cierra', () => {
    pedirDescartar()
    expect(ventana().getByText(TITULO)).toBeTruthy()
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Cancelar'])
    expect(Alert.alert).not.toHaveBeenCalled()
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Cancelar'])
    expect(leerCola('u1')).toHaveLength(1)
  })

  it.each([['Cancelar', 1], ['Descartar', 0]])('«%s» deja %i ventas en la cola y cierra', (boton, quedan) => {
    pedirDescartar()
    tocarBoton(boton)
    pasarPausa()
    expect(leerCola('u1')).toHaveLength(quedan)
    expect(botonesDelAviso()).toEqual([])
  })

  it.each([
    ['A y después B', [0, 1], ['k-A']],
    ['B y después A', [1, 0], ['k-B']],
  ] as const)('dos ventas tocadas seguidas (%s): una sola ventana, y descarta la última tocada', (_orden, orden, quedan) => {
    pedirLasDos(orden)
    expect(ventana().getAllByText(TITULO)).toHaveLength(1)
    expect(ventana().queryByText(/Almacén Luis|Kiosco Beto/)).toBeNull()
    tocarBoton('Descartar')
    pasarPausa()
    expect(claves()).toEqual(quedan)
    expect(botonesDelAviso()).toEqual([])
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it.each([
    ['B, A', [1, 0], ['k-B']],
    ['A, B, A', [0, 1, 0], ['k-B']],
    ['A, A', [0, 0], ['k-B']],
  ] as const)('tocadas %s: descarta solo la última y la otra se puede volver a pedir', (_orden, orden, quedan) => {
    pedirLasDos(orden)
    expect(ventana().getAllByText(TITULO)).toHaveLength(1)
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    tocarBoton('Descartar')
    pasarPausa()
    expect(claves()).toEqual(quedan)
    expect(botonesDelAviso()).toEqual([])
    fireEvent.press(screen.getByText('Descartar'))
    tocarBoton('Descartar')
    pasarPausa()
    expect(claves()).toEqual([])
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it('tocadas dos ventas, «Cancelar» no descarta ninguna', () => {
    pedirLasDos([0, 1])
    const guardadas = JSON.stringify(leerCola('u1'))
    tocarBoton('Cancelar')
    pasarPausa()
    expect(claves()).toEqual(['k-A', 'k-B'])
    expect(JSON.stringify(leerCola('u1'))).toBe(guardadas)
    expect(botonesDelAviso()).toEqual([])
  })

  it('la venta que quedó se puede volver a pedir y descartar', () => {
    pedirLasDos([0, 1])
    tocarBoton('Descartar')
    pasarPausa()
    fireEvent.press(screen.getByText('Descartar'))
    tocarBoton('Descartar')
    pasarPausa()
    expect(claves()).toEqual([])
  })
})

describe('descartar una venta pendiente en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso del sistema con los mismos argumentos', () => {
    pedirDescartar()
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([[TITULO, MENSAJE, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: expect.any(Function) },
    ]]])
    expect(botonesDelAviso()).toEqual([])
  })

  it('dos ventas tocadas seguidas son dos avisos del sistema, cada uno con lo suyo', () => {
    pedirLasDos([0, 1])
    const llamadas = (Alert.alert as jest.Mock).mock.calls
    expect(llamadas.map((l) => l.slice(0, 2))).toEqual([[TITULO, MENSAJE], [TITULO, MENSAJE]])
    act(() => llamadas[1][2][1].onPress())
    expect(claves()).toEqual(['k-A'])
    act(() => llamadas[0][2][1].onPress())
    expect(claves()).toEqual([])
  })
})
