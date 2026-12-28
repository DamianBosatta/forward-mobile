/** «Descartar todas» se confirma en la ventana de la app (inventario, fila 10). */
import React from 'react'
import { Alert } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AnfitrionDeAvisos, asentar, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { BandejaAvisos } from '../BandejaAvisos'

jest.mock('expo-updates', () => ({ isEnabled: true, reloadAsync: jest.fn() }))
const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  api: { get: (url: string) => mockGet(url), post: (url: string, body?: unknown) => mockPost(url, body) },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false }) }))
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
}))

const TITULO = '¿Descartar tu aviso?'
const MENSAJE = 'No los vas a volver a ver en la app ni en la web.'
const aviso = {
  id: 'a1', tipo: 'VentaAutorizada', severidad: 'Info', presentacion: 'Toast', leida: false,
  fechaCreacion: '2026-10-16T12:05:00Z', titulo: 'Aviso a1', mensaje: 'Mensaje a1',
}

async function pedirDescartarTodas() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } })
  render(<AnfitrionDeAvisos><QueryClientProvider client={qc}><BandejaAvisos /></QueryClientProvider></AnfitrionDeAvisos>)
  await screen.findByText('Aviso a1')
  fireEvent.press(screen.getByLabelText('Descartar todas'))
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockGet.mockReset().mockResolvedValue({ items: [aviso], noLeidas: 1, hayMas: false })
  mockPost.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('descartar todas en Android', () => {
  enPlataforma('android')

  it('confirma en la ventana de la app', async () => {
    await pedirDescartarTodas()
    expect(ventana().getByText(TITULO)).toBeTruthy()
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Cancelar'])
    expect(mockPost).not.toHaveBeenCalled()
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it.each([
    ['varios cargados', '¿Descartar tus 2 avisos?', false],
    ['más que los cargados', '¿Descartar todos tus avisos?', true],
  ])('con %s el título es «%s»', async (_caso, titulo, hayMas) => {
    mockGet.mockResolvedValue({ items: [aviso, { ...aviso, id: 'a2', titulo: 'Aviso a2' }], noLeidas: 2, hayMas })
    await pedirDescartarTodas()
    expect(ventana().getByText(titulo)).toBeTruthy()
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Cancelar'])
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it('«Descartar» descarta todas, sin ids, una vez', async () => {
    await pedirDescartarTodas()
    tocarBoton('Descartar')
    await asentar()
    pasarPausa()
    expect(mockPost.mock.calls).toEqual([['/api/v1/Notificaciones/descartar', {}]])
    expect(botonesDelAviso()).toEqual([])
  })

  it('«Cancelar» no descarta nada', async () => {
    await pedirDescartarTodas()
    tocarBoton('Cancelar')
    await asentar()
    pasarPausa()
    expect(mockPost).not.toHaveBeenCalled()
    expect(botonesDelAviso()).toEqual([])
  })

  it('el atrás de Android no la cierra ni descarta', async () => {
    await pedirDescartarTodas()
    atrasDeAndroid()
    await asentar()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Cancelar'])
    expect(mockPost).not.toHaveBeenCalled()
  })
})

describe('descartar todas en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos, sin ventana de la app', async () => {
    await pedirDescartarTodas()
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([[TITULO, MENSAJE, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: expect.any(Function) },
    ]]])
    expect(botonesDelAviso()).toEqual([])
  })
})
