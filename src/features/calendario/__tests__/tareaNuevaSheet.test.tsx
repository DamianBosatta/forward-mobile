import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { CalendarioScreen } from '../CalendarioScreen'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: (url: string, body?: unknown) => mockPost(url, body) },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
let mockAncho = 390
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho, isTablet: mockAncho >= 768, isTabletLandscape: false }),
}))
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}))

const CLIENTES = { items: [{ id: 'c1', direccion: 'Mitre 123', razonSocial: 'Kiosco Sol SRL' }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasNextPage: false }
const permisos = (caps: string[]) =>
  useAuthStore.setState({ user: { id: 'u1', username: 'v', roles: ['Empleado'], permissions: caps.map((module) => ({ module, canRead: true })) } as never })
const pintar = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CalendarioScreen /></QueryClientProvider>)
const urls = () => mockGet.mock.calls.map(([u]) => String(u))

describe.each(TEMAS)('Tarea nueva (%s)', (tema) => {
  beforeEach(() => {
    jest.clearAllMocks()
    storage.clearAll()
    conTema(tema)
    mockAncho = 390
    permisos([])
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-10T01:30:00Z'))
    mockGet.mockImplementation(async (url: string) => {
      if (url.startsWith('/api/v1/socios-comerciales')) return CLIENTES
      if (url === '/api/v1/Users/opciones') return [{ id: 'u2', nombre: 'Marta Pérez' }]
      return []
    })
  })
  afterEach(() => jest.restoreAllMocks())

  const abrir = async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Nueva tarea'))
  }

  it('una tarea general se guarda como evento manual personal con tipoTarea General', async () => {
    mockPost.mockResolvedValue('id')
    await abrir()
    await userEvent.type(screen.getByLabelText('Título'), 'Contar los bultos')
    await userEvent.press(screen.getByLabelText('Guardar tarea'))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Calendario/eventos', expect.objectContaining({ tipo: 'Manual', titulo: 'Contar los bultos', tipoTarea: 'General', visibilidad: 'Personal', avisarDiasAntes: 0, depositoId: expect.any(String) }))
  })

  it('el formulario hace scroll y "Guardar tarea" queda fijo abajo, siempre a la vista', async () => {
    await abrir()
    const scroll = screen.UNSAFE_getAllByType(require('react-native').ScrollView).slice(-1)[0]
    expect(within(scroll).getByLabelText('Título')).toBeTruthy()
    expect(within(scroll).queryByLabelText('Guardar tarea')).toBeNull()
    expect(screen.getByLabelText('Guardar tarea')).toBeTruthy()
  })

  it('sin título no guarda y lo dice', async () => {
    await abrir()
    await userEvent.press(screen.getByLabelText('Guardar tarea'))
    expect(await screen.findByText('Poné un título.')).toBeTruthy()
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('un cobro pide cliente, lo muestra por su dirección y manda cliente y monto', async () => {
    mockPost.mockResolvedValue('id')
    await abrir()
    await userEvent.press(screen.getByLabelText('Cobro'))
    await userEvent.press(screen.getByLabelText('Guardar tarea'))
    expect(await screen.findByText('Elegí un cliente.')).toBeTruthy()
    await userEvent.press(await screen.findByLabelText('Mitre 123, Kiosco Sol SRL'))
    await userEvent.type(screen.getByLabelText('Monto a cobrar (opcional)'), '1500,50')
    await userEvent.press(screen.getByLabelText('Guardar tarea'))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Calendario/eventos', expect.objectContaining({ titulo: 'Cobro pendiente: Mitre 123', tipoTarea: 'CobroPendiente', socioComercialId: 'c1', montoEstimado: 1500.5 }))
  })

  it('una entrega no se repite: no ofrece "Se repite"', async () => {
    await abrir()
    expect(screen.getByLabelText('Se repite')).toBeTruthy()
    await userEvent.press(screen.getByLabelText('Entrega'))
    expect(screen.queryByLabelText('Se repite')).toBeNull()
  })

  it('sin CAP_ASIGNAR_TAREAS no ofrece asignar ni pide las personas', async () => {
    await abrir()
    expect(screen.queryByLabelText('Asignar a')).toBeNull()
    expect(urls()).not.toContain('/api/v1/Users/opciones')
  })

  it('con CAP_ASIGNAR_TAREAS ofrece "A mí" y las personas, y manda asignadosIds', async () => {
    permisos(['CAP_ASIGNAR_TAREAS'])
    mockPost.mockResolvedValue('id')
    await abrir()
    await userEvent.type(screen.getByLabelText('Título'), 'Llamar al proveedor')
    expect(screen.getByLabelText('A mí')).toBeTruthy()
    await userEvent.press(await screen.findByLabelText('Marta Pérez'))
    await userEvent.press(screen.getByLabelText('Guardar tarea'))
    expect(mockPost.mock.calls[0][1].asignadosIds).toEqual(['u2'])
  })

  it('en tablet el mismo formulario se abre y guarda', async () => {
    mockAncho = 834
    mockPost.mockResolvedValue('id')
    await abrir()
    await userEvent.type(screen.getByLabelText('Título'), 'Rendir')
    await userEvent.press(screen.getByLabelText('Guardar tarea'))
    expect(mockPost).toHaveBeenCalledTimes(1)
  })

  it('un error del servidor se muestra y no cierra la hoja', async () => {
    mockPost.mockRejectedValue(new Error('boom'))
    await abrir()
    await userEvent.type(screen.getByLabelText('Título'), 'Rendir')
    await userEvent.press(screen.getByLabelText('Guardar tarea'))
    expect(await screen.findByText(/No se pudo guardar la tarea|boom/)).toBeTruthy()
  })

  it('el evento nuevo hace scroll y "Guardar evento" queda fijo abajo, siempre a la vista', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Nuevo evento'))
    const scroll = screen.UNSAFE_getAllByType(require('react-native').ScrollView).slice(-1)[0]
    expect(within(scroll).getByLabelText('Título')).toBeTruthy()
    expect(within(scroll).getByLabelText('Descripción (opcional)')).toBeTruthy()
    expect(within(scroll).queryByLabelText('Guardar evento')).toBeNull()
    expect(screen.getByLabelText('Guardar evento')).toBeTruthy()
  })

  it('el evento nuevo suma monto estimado, "Todos los meses" y, solo con CAP_VER_TESORERIA, Administración', async () => {
    permisos(['CAP_VER_TESORERIA'])
    mockPost.mockResolvedValue('id')
    pintar()
    await userEvent.press(await screen.findByLabelText('Nuevo evento'))
    await userEvent.type(screen.getByLabelText('Título'), 'Luz')
    await userEvent.type(screen.getByLabelText('Monto estimado (opcional)'), '32000')
    await userEvent.press(screen.getByLabelText('Todos los meses'))
    await userEvent.press(screen.getByLabelText('Administración'))
    await userEvent.press(screen.getByLabelText('Guardar evento'))
    expect(mockPost.mock.calls[0][1]).toMatchObject({ montoEstimado: 32000, visibilidad: 'Administracion', recurrencia: { frecuencia: 'Mensual', intervalo: 1 } })
  })

  it('sin CAP_VER_TESORERIA el evento nuevo no ofrece Administración y viaja personal', async () => {
    mockPost.mockResolvedValue('id')
    pintar()
    await userEvent.press(await screen.findByLabelText('Nuevo evento'))
    expect(screen.queryByLabelText('Quién lo ve')).toBeNull()
    await userEvent.type(screen.getByLabelText('Título'), 'Luz')
    await userEvent.press(screen.getByLabelText('Guardar evento'))
    expect(mockPost.mock.calls[0][1].visibilidad).toBe('Personal')
  })
})
