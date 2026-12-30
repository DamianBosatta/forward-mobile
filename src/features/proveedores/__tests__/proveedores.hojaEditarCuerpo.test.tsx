import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { sociosKeys } from '@/libs/api-client/socios'
import { api } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { clienteDeLista, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { HojaEditarProveedor } from '../components/HojaEditarProveedor'
import { ProveedorForm } from '../components/ProveedorForm'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}))
jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
  usePreventRemove: () => jest.fn(),
}))
jest.mock('@/core/ui/Toast', () => ({ useToast: () => ({ show: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn(), put: jest.fn() }, API_URL: '' }))

const get = api.get as jest.Mock
const put = api.put as jest.Mock

const HORARIO = [{ dia: 2, desde: '08:00', hasta: '16:00' }]
const FRANJA = [{ dia: 4, desde: '10:00', hasta: '12:00' }]
const PROVEEDOR = {
  ...clienteDeLista(),
  id: 'p1', tipo: 'Proveedor', razonSocial: 'Distribuidora Sur SA', cuit: '30-71234567-1', condicionIva: 'Responsable Inscripto',
  email: 'ventas@sur.com', telefono: '1145550000', direccion: 'Ruta 2 km 40', nombreFantasia: 'Sur', nombreContacto: 'Marta',
  localidad: 'Berisso', horario: HORARIO, franjaEntrega: FRANJA, condicionPago: { tipo: 'DiasDesdeFactura', dias: 30 }, puedeEditar: true,
}
const SIN_CAMBIOS = {
  id: 'p1', razonSocial: 'Distribuidora Sur SA', cuit: '30-71234567-1', condicionIva: 'Responsable Inscripto', telefono: '1145550000',
  condicionPago: { tipo: 'DiasDesdeFactura', dias: 30 }, direccion: 'Ruta 2 km 40', nombreFantasia: 'Sur', nombreContacto: 'Marta',
  email: 'ventas@sur.com', horario: HORARIO, franjaEntrega: FRANJA,
}

beforeEach(() => {
  jest.clearAllMocks()
  get.mockResolvedValue(PROVEEDOR)
  put.mockResolvedValue(true)
  useAuthStore.setState({ user: { id: 'u1', username: 'a', email: 'a@x.com', roles: ['Administrador'], permissions: [
    { module: 'MOD_PROVEEDORES', canRead: true, canUpdate: true },
  ] } as never })
})

async function abrir(paso: PasoDeEdicion, campo: string) {
  renderConQuery(<HojaEditarProveedor id="p1" paso={paso} onClose={jest.fn()} />)
  await screen.findByLabelText(campo)
}
async function cuerpoEnviado() {
  fireEvent.press(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
  expect(put.mock.calls[0]![0]).toBe('/api/v1/socios-comerciales/p1')
  return put.mock.calls[0]![1]
}

/** Renders the sheet and returns a way to deliver a newer record, as a refetch while it is open would. */
function conRefetch(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
  return async (nuevo: unknown) => {
    get.mockResolvedValue(nuevo)
    await act(async () => { await qc.invalidateQueries({ queryKey: sociosKeys.all }) })
    // React Query avisa a quien observa en un turno aparte: se espera a que la pantalla tenga lo nuevo.
    await act(() => new Promise<void>(r => setTimeout(r, 20)))
  }
}

describe('hoja de edición del proveedor: cuerpo entero del PUT', () => {
  it('contacto: cambia teléfono, contacto y email y el resto viaja igual', async () => {
    await abrir('contacto', 'Teléfono')
    fireEvent.changeText(screen.getByLabelText('Teléfono'), '221 555-0000')
    fireEvent.changeText(screen.getByLabelText('Persona de contacto'), 'Raúl')
    fireEvent.changeText(screen.getByLabelText('Email'), 'raul@sur.com')
    expect(await cuerpoEnviado()).toStrictEqual({ ...SIN_CAMBIOS, telefono: '221 555-0000', nombreContacto: 'Raúl', email: 'raul@sur.com' })
  })

  it('dirección: cambia dirección y localidad y el resto viaja igual', async () => {
    await abrir('direccion', 'Dirección')
    fireEvent.changeText(screen.getByLabelText('Dirección'), 'Calle 7 1234')
    fireEvent.changeText(screen.getByLabelText('Localidad'), 'Ensenada')
    expect(await cuerpoEnviado()).toStrictEqual({ ...SIN_CAMBIOS, direccion: 'Calle 7 1234', localidad: 'Ensenada' })
  })

  it('datos fiscales: cambia razón social y condición de IVA y el resto viaja igual', async () => {
    await abrir('fiscales', 'Razón social')
    fireEvent.changeText(screen.getByLabelText('Razón social'), 'Distribuidora Norte SA')
    fireEvent.press(screen.getByRole('radio', { name: 'Exento' }))
    expect(await cuerpoEnviado()).toStrictEqual({ ...SIN_CAMBIOS, razonSocial: 'Distribuidora Norte SA', condicionIva: 'Exento' })
  })

  it('pago: cambia los días y el resto viaja igual', async () => {
    await abrir('pago', 'Días')
    fireEvent.changeText(screen.getByLabelText('Días'), '45')
    expect(await cuerpoEnviado()).toStrictEqual({ ...SIN_CAMBIOS, condicionPago: { tipo: 'DiasDesdeFactura', dias: 45 } })
  })

  it('sin condición de pago cargada, cambiar el teléfono no le inventa "Contado"', async () => {
    get.mockResolvedValue({ ...PROVEEDOR, condicionPago: undefined })
    await abrir('contacto', 'Teléfono')
    fireEvent.changeText(screen.getByLabelText('Teléfono'), '221 555-0000')
    const { condicionPago: _sin, ...resto } = SIN_CAMBIOS
    expect(await cuerpoEnviado()).toStrictEqual({ ...resto, telefono: '221 555-0000' })
  })

  it('sin condición de pago cargada, guardar la hoja de pago sí manda la elegida', async () => {
    get.mockResolvedValue({ ...PROVEEDOR, condicionPago: undefined })
    renderConQuery(<HojaEditarProveedor id="p1" paso="pago" onClose={jest.fn()} />)
    await screen.findByRole('radio', { name: 'Contado' })
    expect(await cuerpoEnviado()).toStrictEqual({ ...SIN_CAMBIOS, condicionPago: { tipo: 'Contado' } })
  })

  it('el formulario completo manda lo mismo que antes', async () => {
    get.mockResolvedValue({ ...PROVEEDOR, condicionPago: undefined })
    renderConQuery(<ProveedorForm id="p1" />)
    await screen.findByDisplayValue('1145550000')
    fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(put.mock.calls[0]![1]).toStrictEqual({ ...SIN_CAMBIOS, condicionPago: { tipo: 'Contado' } })
  })
})

describe('el detalle cambia mientras la hoja está abierta', () => {
  const NUEVO = { ...PROVEEDOR, email: 'nuevo@sur.com', nombreContacto: 'Nuevo contacto', direccion: 'Calle nueva 1', localidad: 'Ensenada', condicionPago: { tipo: 'DiasDesdeFactura', dias: 60 } }
  const ACTUALES = { ...SIN_CAMBIOS, email: 'nuevo@sur.com', nombreContacto: 'Nuevo contacto', direccion: 'Calle nueva 1', localidad: 'Ensenada', condicionPago: { tipo: 'DiasDesdeFactura', dias: 60 } }

  it('hoja: lo no tocado viaja como está guardado ahora', async () => {
    const llega = conRefetch(<HojaEditarProveedor id="p1" paso="contacto" onClose={jest.fn()} />)
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '221 555-0000')
    await llega(NUEVO)
    // La localidad ausente es "no tocar" en el servidor.
    const { localidad: _sin, ...esperado } = { ...ACTUALES, telefono: '221 555-0000' }
    expect(await cuerpoEnviado()).toStrictEqual(esperado)
  })

  it('formulario completo con un email viejo inválido: no lo manda y dice dónde corregirlo', async () => {
    get.mockResolvedValue({ ...PROVEEDOR, email: 'no-es-un-email' })
    renderConQuery(<ProveedorForm id="p1" />)
    await screen.findByDisplayValue('1145550000')
    fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText('Falta corregir el email en «Contacto».')).toBeTruthy()
    expect(put).not.toHaveBeenCalled()
  })

  it('formulario completo: lo no tocado viaja como está guardado ahora', async () => {
    const llega = conRefetch(<ProveedorForm id="p1" />)
    fireEvent.changeText(await screen.findByDisplayValue('1145550000'), '221 555-0000')
    await llega({ ...NUEVO, razonSocial: 'Distribuidora Nueva SA', telefono: '999' })
    fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }))
    // El teléfono lo cambiaron los dos: se elige lo escrito y el resto viaja igual.
    fireEvent.press(await screen.findByRole('radio', { name: 'Lo que cargaste: 221 555-0000' }))
    expect(put).not.toHaveBeenCalled()
    fireEvent.press(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    const { localidad: _sin, ...esperado } = { ...ACTUALES, razonSocial: 'Distribuidora Nueva SA', telefono: '221 555-0000' }
    expect(put.mock.calls[0]![1]).toStrictEqual(esperado)
  })
})
