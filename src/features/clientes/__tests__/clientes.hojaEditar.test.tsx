import React from 'react'
import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { onlineManager } from '@tanstack/react-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { avisar } from '@/core/avisos/avisar'
import { sociosKeys } from '@/libs/api-client/socios'
import { clienteDeLista, conPermisos, renderConQuery } from '../__testing__/ayuda'
import { HojaEditarCliente } from '../components/HojaEditarCliente'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'

const mockPush = jest.fn()
const mockShow = jest.fn()
// El setup global lo apaga; acá se prueba el aviso de verdad.
jest.unmock('@/core/hooks/useCambiosSinGuardar')
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
  usePreventRemove: () => jest.fn(),
}))
jest.mock('@/core/ui/Toast', () => ({ useToast: () => ({ show: mockShow }) }))
jest.mock('@/core/avisos/avisar', () => ({ avisar: jest.fn() }))
jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn(), post: jest.fn(), put: jest.fn() }, API_URL: '' }))

const get = api.get as jest.Mock
const put = api.put as jest.Mock
const onClose = jest.fn()
const VENDEDOR = [{ module: 'MOD_CLIENTES', canRead: true, canUpdate: true }]
const CLIENTE = { ...clienteDeLista(), cuit: '30-71234567-1', localidad: 'Tolosa', puedeEditar: true, puedeEditarCondicionesPago: false, horario: [], condicionesDeCompraFaltantes: [] }

beforeEach(() => {
  jest.clearAllMocks()
  get.mockResolvedValue(CLIENTE)
  put.mockResolvedValue(true)
  conPermisos(VENDEDOR)
})

const abrir = (paso: PasoDeEdicion | null) => renderConQuery(<HojaEditarCliente id="c1" paso={paso} onClose={onClose} />)
const guardar = () => fireEvent.press(screen.getByRole('button', { name: 'Guardar' }))
const cambiarTelefono = async () => fireEvent.changeText(await screen.findByLabelText('Teléfono'), '221 555-0000')

describe('hoja de edición del cliente', () => {
  it('cerrada no pide nada', () => {
    abrir(null)
    expect(get).not.toHaveBeenCalled()
  })

  it('no guarda lo viejo del caché: espera el detalle fresco', async () => {
    let llega: (v: unknown) => void = () => undefined
    get.mockReturnValue(new Promise(r => { llega = r }))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    qc.setQueryData(sociosKeys.detail('c1'), { ...CLIENTE, direccion: 'Dirección vieja' })
    render(<QueryClientProvider client={qc}><HojaEditarCliente id="c1" paso="contacto" onClose={onClose} /></QueryClientProvider>)
    expect(screen.queryByLabelText('Teléfono')).toBeNull()
    guardar()
    expect(put).not.toHaveBeenCalled()
    llega(CLIENTE)
    await cambiarTelefono()
    guardar()
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(put.mock.calls[0]![1].direccion).toBe('Av. del Valle 89')
  })

  it('si el detalle no carga, lo dice y deja reintentar', async () => {
    get.mockRejectedValue(new Error('red'))
    abrir('contacto')
    await userEvent.press(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(get).toHaveBeenCalledTimes(2)
    expect(put).not.toHaveBeenCalled()
  })

  it('doble toque: un solo PUT, y mientras guarda no se cierra', async () => {
    put.mockReturnValue(new Promise(() => undefined))
    abrir('contacto')
    await cambiarTelefono()
    guardar()
    guardar()
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    fireEvent.press(screen.getByLabelText('Cerrar', { includeHiddenElements: true }))
    expect(onClose).not.toHaveBeenCalled()
    expect(avisar).not.toHaveBeenCalled()
  })

  it('al guardar avisa y cierra', async () => {
    abrir('contacto')
    await cambiarTelefono()
    guardar()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(mockShow).toHaveBeenCalledWith('Cliente actualizado', 'success')
  })

  it('con cambios sin guardar pregunta antes de cerrar', async () => {
    abrir('contacto')
    await cambiarTelefono()
    fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).not.toHaveBeenCalled()
    expect(avisar).toHaveBeenCalledWith('Salir sin guardar', expect.any(String), expect.any(Array))
  })

  it('sin cambios cierra directo', async () => {
    abrir('contacto')
    await screen.findByLabelText('Teléfono')
    fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('elegir: sin permiso de pago no lo ofrece, y el bloque se abre en la misma hoja', async () => {
    abrir('elegir')
    await userEvent.press(await screen.findByRole('button', { name: 'Contacto' }))
    expect(screen.getByLabelText('Teléfono')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Contacto' })).toBeNull()
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('elegir: la condición de pago solo con el permiso', async () => {
    abrir('elegir')
    await screen.findByRole('button', { name: 'Contacto' })
    expect(screen.queryByRole('button', { name: 'Condición de pago' })).toBeNull()
    conPermisos([...VENDEDOR, { module: 'CAP_AUTORIZAR_VENTA', canRead: true }])
    abrir('elegir')
    expect(await screen.findByRole('button', { name: 'Condición de pago' })).toBeTruthy()
  })

  it('«Todos los datos» cierra la hoja y abre el formulario de hoy', async () => {
    abrir('elegir')
    await userEvent.press(await screen.findByRole('button', { name: 'Todos los datos' }))
    expect(onClose).toHaveBeenCalled()
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/socios/nuevo', params: { id: 'c1' } })
  })

  it('a quien no es administrador la dirección, la razón social y el CUIT le quedan bloqueados', async () => {
    abrir('direccion')
    await screen.findByLabelText('Localidad (para armar el recorrido)')
    expect(screen.queryByLabelText('Dirección de entrega')).toBeNull()
    abrir('fiscales')
    await screen.findByRole('radio', { name: 'Exento' })
    expect(screen.queryByLabelText('Razón social')).toBeNull()
    expect(screen.queryByLabelText('CUIT')).toBeNull()
  })

  it('sin permiso de edición no hay campos ni guardar', async () => {
    get.mockResolvedValue({ ...CLIENTE, puedeEditar: false })
    abrir('contacto')
    expect(await screen.findByText('No tenés permiso para editar estos datos.')).toBeTruthy()
    expect(screen.queryByLabelText('Teléfono')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull()
  })

  it('un CUIT viejo inválido no queda mudo al cambiar el teléfono', async () => {
    conPermisos(VENDEDOR)
    const { useAuthStore } = require('@/core/auth/store/auth.store')
    useAuthStore.setState({ user: { ...useAuthStore.getState().user, roles: ['Administrador'] } })
    get.mockResolvedValue({ ...CLIENTE, cuit: '30-11111111-1' })
    abrir('contacto')
    await cambiarTelefono()
    guardar()
    expect(await screen.findByText('Falta corregir el CUIT en «Datos fiscales».')).toBeTruthy()
    expect(put).not.toHaveBeenCalled()
  })

  it('un email viejo inválido frena el cambio de teléfono y se marca en su campo: el servidor lo rechazaría', async () => {
    get.mockResolvedValue({ ...CLIENTE, email: 'no-es-un-email' })
    abrir('contacto')
    await cambiarTelefono()
    guardar()
    expect(await screen.findByText('Email inválido')).toBeTruthy()
    expect(put).not.toHaveBeenCalled()
  })

  it('un email viejo inválido, desde otro bloque, dice dónde corregirlo', async () => {
    get.mockResolvedValue({ ...CLIENTE, email: 'no-es-un-email' })
    abrir('direccion')
    fireEvent.changeText(await screen.findByLabelText('Localidad (para armar el recorrido)'), 'City Bell')
    guardar()
    expect(await screen.findByText(/Falta corregir el email/)).toBeTruthy()
    expect(put).not.toHaveBeenCalled()
  })

  it('un email tocado y mal escrito no se manda', async () => {
    abrir('contacto')
    fireEvent.changeText(await screen.findByLabelText('Email'), 'mal')
    guardar()
    expect(await screen.findByText('Email inválido')).toBeTruthy()
    expect(put).not.toHaveBeenCalled()
  })

  it('si el servidor rechaza, muestra su mensaje y la hoja sigue abierta', async () => {
    put.mockRejectedValue(new Error('rechazo'))
    abrir('contacto')
    await cambiarTelefono()
    guardar()
    expect(await screen.findByText('rechazo')).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('guardar sin señal', () => {
  afterEach(() => act(() => onlineManager.setOnline(true)))

  async function guardarSinSenal() {
    // El proveedor de consultas sigue montado, como en la app: al cerrar se va solo la hoja.
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    const con = (hijo: React.ReactNode) => <QueryClientProvider client={qc}>{hijo}</QueryClientProvider>
    const { rerender } = render(con(<HojaEditarCliente id="c1" paso="contacto" onClose={onClose} />))
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '221 555-0000')
    act(() => onlineManager.setOnline(false))
    fireEvent.press(screen.getByRole('button', { name: 'Guardar' }))
    await screen.findByText(/espera señal/)
    return () => rerender(con(<HojaEditarCliente id="c1" paso={null} onClose={onClose} />))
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
    await waitFor(() => expect(mockShow).toHaveBeenCalledWith('Cliente actualizado', 'success'))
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
