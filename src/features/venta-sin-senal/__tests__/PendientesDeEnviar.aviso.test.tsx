/** «¿Descartar esta venta?» sale en la ventana de la app (inventario, fila 21). */
import React from 'react'
import { Alert } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'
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

function pedirDescartar() {
  const v = encolarVenta('u1', {
    alta: {
      clienteId: 'c1', depositoId: DEPOSITO_CENTRAL_ID, tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false,
      descuentoGeneral: 0, items: [{ productoId: 'p1', cantidad: 6, descuentoPorcentaje: 0 }], claveIdempotencia: 'mobile-p1',
    },
    cliente: { razonSocial: 'Almacén Luis' } as never, visto: { total: 600, precios: { p1: 100 } },
  })
  cambiarEstado('u1', v.clave, { tipo: 'revisar', mensaje: 'El servidor la rechazó.' })
  render(<AnfitrionDeAvisos><QueryClientProvider client={new QueryClient()}><PendientesDeEnviar /></QueryClientProvider></AnfitrionDeAvisos>)
  fireEvent.press(screen.getByText('Descartar'))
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
})
