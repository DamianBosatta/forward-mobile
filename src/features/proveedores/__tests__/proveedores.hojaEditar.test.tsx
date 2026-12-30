import React from 'react'
import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { onlineManager } from '@tanstack/react-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { sociosKeys } from '@/libs/api-client/socios'
import { api } from '@/core/api/client'
import { avisar } from '@/core/avisos/avisar'
import { clienteDeLista, conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { HojaEditarProveedor } from '../components/HojaEditarProveedor'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'

const mockPush = jest.fn()
// El setup global lo apaga; acá se prueba el aviso de verdad.
jest.unmock('@/core/hooks/useCambiosSinGuardar')
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
  usePreventRemove: () => jest.fn(),
}))
const mockShow = jest.fn()
jest.mock('@/core/ui/Toast', () => ({ useToast: () => ({ show: mockShow }) }))
jest.mock('@/core/avisos/avisar', () => ({ avisar: jest.fn() }))
jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn(), post: jest.fn(), put: jest.fn() }, API_URL: '' }))

const get = api.get as jest.Mock
const put = api.put as jest.Mock
const onClose = jest.fn()
const PROVEEDOR = { ...clienteDeLista(), id: 'p1', tipo: 'Proveedor', cuit: '30-71234567-1', direccion: 'Ruta 2 km 40', condicionPago: { tipo: 'Contado' }, puedeEditar: true }

beforeEach(() => {
  jest.clearAllMocks()
  get.mockResolvedValue(PROVEEDOR)
  put.mockResolvedValue(true)
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true, canUpdate: true }])
})

const abrir = (paso: PasoDeEdicion | null) => renderConQuery(<HojaEditarProveedor id="p1" paso={paso} onClose={onClose} />)
const guardar = () => fireEvent.press(screen.getByRole('button', { name: 'Guardar' }))

describe('hoja de edición del proveedor', () => {
  it('cerrada no pide nada', () => {
    abrir(null)
    expect(get).not.toHaveBeenCalled()
  })

  it('no guarda lo viejo del caché: espera el detalle fresco', async () => {
    let llega: (v: unknown) => void = () => undefined
    get.mockReturnValue(new Promise(r => { llega = r }))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    qc.setQueryData(sociosKeys.detail('p1'), { ...PROVEEDOR, direccion: 'Dirección vieja' })
    render(<QueryClientProvider client={qc}><HojaEditarProveedor id="p1" paso="contacto" onClose={onClose} /></QueryClientProvider>)
    expect(screen.queryByLabelText('Teléfono')).toBeNull()
    guardar()
    expect(put).not.toHaveBeenCalled()
    llega(PROVEEDOR)
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '221 555-0000')
    guardar()
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(put.mock.calls[0]![1].direccion).toBe('Ruta 2 km 40')
  })

  it('a quien no es administrador la dirección cargada le queda bloqueada', async () => {
    abrir('direccion')
    await screen.findByLabelText('Localidad')
    expect(screen.queryByLabelText('Dirección')).toBeNull()
    expect(screen.getByLabelText(/Dirección: Ruta 2 km 40/)).toBeTruthy()
  })

  // El servidor rechaza cualquier PUT con un email mal escrito, también el guardado de antes (M7).
  it('un email viejo inválido frena el guardado y lo marca en su campo', async () => {
    get.mockResolvedValue({ ...PROVEEDOR, email: 'no-es-un-email' })
    abrir('contacto')
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '221 555-0000')
    guardar()
    expect(await screen.findByText('Email inválido')).toBeTruthy()
    expect(put).not.toHaveBeenCalled()
  })

  it('en una hoja sin email, el aviso nombra el dato y dónde corregirlo', async () => {
    get.mockResolvedValue({ ...PROVEEDOR, email: 'no-es-un-email' })
    abrir('direccion')
    fireEvent.changeText(await screen.findByLabelText('Localidad'), 'Ensenada')
    guardar()
    expect(await screen.findByText('Falta corregir el email en «Contacto».')).toBeTruthy()
    expect(put).not.toHaveBeenCalled()
  })

  it('un email tocado y mal escrito no se manda', async () => {
    abrir('contacto')
    fireEvent.changeText(await screen.findByLabelText('Email'), 'mal')
    guardar()
    expect(await screen.findByText('Email inválido')).toBeTruthy()
    expect(put).not.toHaveBeenCalled()
  })

  it('una razón social vieja demasiado corta no queda muda al cambiar el teléfono', async () => {
    const { useAuthStore } = require('@/core/auth/store/auth.store')
    useAuthStore.setState({ user: { ...useAuthStore.getState().user, roles: ['Administrador'] } })
    get.mockResolvedValue({ ...PROVEEDOR, razonSocial: 'AB' })
    abrir('contacto')
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '221 555-0000')
    guardar()
    expect(await screen.findByText('Falta corregir la razón social en «Datos fiscales».')).toBeTruthy()
    expect(put).not.toHaveBeenCalled()
  })

  it('con cambios sin guardar pregunta antes de cerrar', async () => {
    abrir('contacto')
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '221 555-0000')
    fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).not.toHaveBeenCalled()
    expect(avisar).toHaveBeenCalledWith('Salir sin guardar', expect.any(String), expect.any(Array))
  })

  it('«Todos los datos» cierra la hoja y abre el formulario de hoy', async () => {
    abrir('elegir')
    await userEvent.press(await screen.findByRole('button', { name: 'Todos los datos' }))
    expect(onClose).toHaveBeenCalled()
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/proveedores/nuevo', params: { id: 'p1' } })
  })

  it('sin permiso de edición no hay campos ni guardar', async () => {
    conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true }])
    abrir('contacto')
    expect(await screen.findByText('No tenés permiso para editar estos datos.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull()
  })
})

describe('guardar sin señal', () => {
  afterEach(() => act(() => onlineManager.setOnline(true)))

  async function guardarSinSenal() {
    // El proveedor de consultas sigue montado, como en la app: al cerrar se va solo la hoja.
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    const con = (hijo: React.ReactNode) => <QueryClientProvider client={qc}>{hijo}</QueryClientProvider>
    const { rerender } = render(con(<HojaEditarProveedor id="p1" paso="contacto" onClose={onClose} />))
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '221 555-0000')
    act(() => onlineManager.setOnline(false))
    fireEvent.press(screen.getByRole('button', { name: 'Guardar' }))
    await screen.findByText(/espera señal/)
    return () => rerender(con(<HojaEditarProveedor id="p1" paso={null} onClose={onClose} />))
  }
  const volverLaSenal = async () => { await act(async () => { onlineManager.setOnline(true) }) }

  it('sin detalle guardado lo dice y deja reintentar', async () => {
    act(() => onlineManager.setOnline(false))
    abrir('contacto')
    expect(await screen.findByText(/no hay señal/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('lo avisa, no deja guardar otra vez y se puede cerrar sin preguntar; al volver sale una vez', async () => {
    const cerrarHoja = await guardarSinSenal()
    expect(screen.getByRole('button', { name: 'Guardar' }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }))
    fireEvent.press(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(avisar).not.toHaveBeenCalled()
    cerrarHoja()
    expect(put).not.toHaveBeenCalled()
    await volverLaSenal()
    await waitFor(() => expect(mockShow).toHaveBeenCalledWith('Proveedor actualizado', 'success'))
    expect(put).toHaveBeenCalledTimes(1)
    // La hoja ya estaba cerrada: no cierra lo que se haya abierto después.
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('si el servidor lo rechaza con la hoja ya cerrada, lo dice igual', async () => {
    put.mockRejectedValue(new Error('rechazado'))
    const cerrarHoja = await guardarSinSenal()
    cerrarHoja()
    await volverLaSenal()
    await waitFor(() => expect(mockShow).toHaveBeenCalledWith('rechazado', 'error'))
    expect(put).toHaveBeenCalledTimes(1)
  })
})
