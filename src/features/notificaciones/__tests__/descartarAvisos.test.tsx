/**
 * S14 (mobile): cada aviso tiene una cruz que lo descarta, "Descartar todas" pide confirmar y no manda ids,
 * un tipo desconocido va con ícono neutro y sin área, y la bandeja se ve de a tres con "Ver N más".
 */
import React from 'react'
import { Alert } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { BandejaAvisos } from '../BandejaAvisos'
import { AvisoFila } from '../AvisoFila'
import { tituloDescartarTodas } from '../useDescartarAvisos'

jest.mock('expo-updates', () => ({ isEnabled: true, reloadAsync: jest.fn() }))

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  api: { get: (url: string) => mockGet(url), post: (url: string, body?: unknown) => mockPost(url, body) },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false }),
}))
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
}))

const aviso = (id: string, o: Record<string, unknown> = {}) => ({
  id, tipo: 'VentaAutorizada', severidad: 'Info', presentacion: 'Toast', leida: false,
  fechaCreacion: '2026-10-16T12:05:00Z', titulo: `Aviso ${id}`, mensaje: `Mensaje ${id}`, ...o,
})
type PropsAviso = React.ComponentProps<typeof AvisoFila>['aviso']
const CINCO = ['a1', 'a2', 'a3', 'a4', 'a5'].map((id) => aviso(id))

function pintar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><BandejaAvisos /></QueryClientProvider>)
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-16T18:00:00Z'))
  mockGet.mockResolvedValue({ items: CINCO, noLeidas: 5, hayMas: false })
  mockPost.mockResolvedValue(undefined)
})
afterEach(() => jest.restoreAllMocks())

describe('Descartar avisos', () => {
  it('la cruz de un aviso llama al endpoint con el id de ese aviso y vuelve a pedir la lista', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Descartar aviso: Aviso a2'))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Notificaciones/descartar', { ids: ['a2'] })
    await waitFor(() => expect(mockGet.mock.calls.length).toBeGreaterThan(1))
  })

  it('"Descartar todas" pide confirmar y, al confirmar, no manda ids', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    pintar()
    await screen.findByText('Aviso a1')
    await userEvent.press(screen.getByLabelText('Descartar todas'))
    expect(mockPost).not.toHaveBeenCalled()
    expect(alerta).toHaveBeenCalledTimes(1)
    const [titulo, , botones] = alerta.mock.calls[0]
    expect(titulo).toBe('¿Descartar tus 5 avisos?')
    expect(botones?.map((b) => b.text)).toEqual(['Cancelar', 'Descartar'])
    botones?.[1].onPress?.()
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Notificaciones/descartar', {}))
  })

  it('cancelar el diálogo no descarta nada', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    pintar()
    await screen.findByText('Aviso a1')
    await userEvent.press(screen.getByLabelText('Descartar todas'))
    alerta.mock.calls[0][2]?.[0].onPress?.()
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('con más avisos que los cargados, el título dice "todos tus avisos"', async () => {
    mockGet.mockResolvedValue({ items: CINCO, noLeidas: 9, hayMas: true })
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    pintar()
    await screen.findByText('Aviso a1')
    await userEvent.press(screen.getByLabelText('Descartar todas'))
    expect(alerta.mock.calls[0][0]).toBe('¿Descartar todos tus avisos?')
    expect(tituloDescartarTodas(5, true)).toBe('¿Descartar todos tus avisos?')
  })

  it('si el servidor falla al descartar, se ve el mensaje', async () => {
    mockPost.mockRejectedValue(new Error('No se pudo descartar ahora.'))
    pintar()
    await userEvent.press(await screen.findByLabelText('Descartar aviso: Aviso a1'))
    expect(await screen.findByText('No se pudo descartar ahora.')).toBeTruthy()
  })

  it('se ven tres avisos y "Ver 2 más" expande; "Ver menos" los recoge', async () => {
    pintar()
    expect(await screen.findByText('Aviso a3')).toBeTruthy()
    expect(screen.queryByText('Aviso a4')).toBeNull()
    await userEvent.press(screen.getByText('Ver 2 más'))
    expect(screen.getByText('Aviso a5')).toBeTruthy()
    await userEvent.press(screen.getByText('Ver menos'))
    expect(screen.queryByText('Aviso a4')).toBeNull()
  })
})

describe('Ícono y área por tipo', () => {
  const props = { destino: { tipo: 'ninguno' as const }, cuando: '09:05', onPress: jest.fn() }

  it('un tipo conocido muestra su área', () => {
    render(<AvisoFila aviso={aviso('x', { tipo: 'PagoProveedorVencido' }) as PropsAviso} {...props} />)
    expect(screen.getByText(/^Cobros y pagos · 09:05/)).toBeTruthy()
  })

  it('un tipo desconocido muestra el ícono neutro (campana) y no inventa un área', () => {
    render(<AvisoFila aviso={aviso('x', { tipo: 'TipoDelFuturo' }) as unknown as PropsAviso} {...props} />)
    const fila = screen.getByLabelText('Aviso x, sin leer')
    expect(within(fila).getByText(/^09:05/)).toBeTruthy()
    expect(within(fila).queryByText(/Ventas|Cobros|Calendario|Clientes/)).toBeNull()
    expect(within(fila).UNSAFE_queryByType(require('lucide-react-native').Bell)).toBeTruthy()
  })
})
