import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { sociosKeys } from '@/libs/api-client/socios'
import { api } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { clienteDeLista, renderConQuery } from '../__testing__/ayuda'
import { HojaEditarCliente } from '../components/HojaEditarCliente'
import { ClienteForm } from '../components/ClienteForm'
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

// Every field loaded and none equal to a form default, so a default can never pass as "kept".
const HORARIO = [{ dia: 1, desde: '09:00', hasta: '13:00' }, { dia: 3, desde: '09:00', hasta: '13:00' }]
const CLIENTE = {
  ...clienteDeLista(),
  razonSocial: 'Graciela Ruiz SRL', cuit: '30-71234567-1', condicionIva: 'Monotributista', email: 'chela@kiosco.com',
  telefono: '1146582291', direccion: 'Av. del Valle 89', nombreFantasia: 'Kiosco Chela', nombreContacto: 'Chela', localidad: 'Tolosa',
  horario: HORARIO,
  condicionesPagoCliente: [{ tipo: 'DiasDesdeFactura', dias: 30, predeterminada: true }, { tipo: 'Contado', predeterminada: false }],
  topeCredito: 500000, puedeEditar: true, puedeEditarCondicionesPago: true, condicionesDeCompraFaltantes: [],
}
const SIN_CAMBIOS = {
  id: 'c1',
  direccion: 'Av. del Valle 89', nombreFantasia: 'Kiosco Chela', nombreContacto: 'Chela', telefono: '1146582291',
  razonSocial: 'Graciela Ruiz SRL', cuit: '30-71234567-1', condicionIva: 'Monotributista', email: 'chela@kiosco.com',
  localidad: 'Tolosa', horario: HORARIO,
}

beforeEach(() => {
  jest.clearAllMocks()
  get.mockResolvedValue(CLIENTE)
  put.mockResolvedValue(true)
  useAuthStore.setState({ user: { id: 'u1', username: 'a', email: 'a@x.com', roles: ['Administrador'], permissions: [
    { module: 'MOD_CLIENTES', canRead: true, canUpdate: true }, { module: 'CAP_AUTORIZAR_VENTA', canRead: true },
  ] } as never })
})

async function abrir(paso: PasoDeEdicion, campo: string) {
  renderConQuery(<HojaEditarCliente id="c1" paso={paso} onClose={jest.fn()} />)
  await screen.findByLabelText(campo)
}
async function cuerpoEnviado() {
  fireEvent.press(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
  expect(put.mock.calls[0]![0]).toBe('/api/v1/socios-comerciales/c1')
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

describe('hoja de edición del cliente: cuerpo entero del PUT', () => {
  it('contacto: cambia teléfono, contacto y email y el resto viaja igual', async () => {
    await abrir('contacto', 'Teléfono')
    fireEvent.changeText(screen.getByLabelText('Teléfono'), '221 555-0000')
    fireEvent.changeText(screen.getByLabelText('Persona de contacto'), 'Raúl')
    fireEvent.changeText(screen.getByLabelText('Email'), 'raul@kiosco.com')
    expect(await cuerpoEnviado()).toStrictEqual({ ...SIN_CAMBIOS, telefono: '221 555-0000', nombreContacto: 'Raúl', email: 'raul@kiosco.com' })
  })

  it('dirección: cambia dirección y localidad y el resto viaja igual', async () => {
    await abrir('direccion', 'Dirección de entrega')
    fireEvent.changeText(screen.getByLabelText('Dirección de entrega'), 'Calle 7 1234')
    fireEvent.changeText(screen.getByLabelText('Localidad (para armar el recorrido)'), 'Ringuelet')
    expect(await cuerpoEnviado()).toStrictEqual({ ...SIN_CAMBIOS, direccion: 'Calle 7 1234', localidad: 'Ringuelet' })
  })

  it('datos fiscales: cambia razón social y condición de IVA y el resto viaja igual', async () => {
    await abrir('fiscales', 'Razón social')
    fireEvent.changeText(screen.getByLabelText('Razón social'), 'Ruiz Hermanos SA')
    fireEvent.press(screen.getByRole('radio', { name: 'Exento' }))
    expect(await cuerpoEnviado()).toStrictEqual({ ...SIN_CAMBIOS, razonSocial: 'Ruiz Hermanos SA', condicionIva: 'Exento' })
  })

  it('pago: cambia el tope; las condiciones sin tocar no viajan', async () => {
    await abrir('pago', 'Tope de crédito')
    fireEvent.changeText(screen.getByLabelText('Tope de crédito'), '600000')
    expect(await cuerpoEnviado()).toStrictEqual({ ...SIN_CAMBIOS, topeCredito: { monto: 600000 } })
  })

  it('el formulario completo manda lo mismo que antes', async () => {
    renderConQuery(<ClienteForm id="c1" />)
    await screen.findByDisplayValue('1146582291')
    fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(put.mock.calls[0]![1]).toStrictEqual(SIN_CAMBIOS)
  })
})

describe('el detalle cambia mientras la hoja está abierta', () => {
  const NUEVO = {
    ...CLIENTE, email: 'nuevo@kiosco.com', nombreContacto: 'Nuevo contacto', direccion: 'Calle nueva 1', localidad: 'Ensenada',
    horario: [{ dia: 5, desde: '08:00', hasta: '12:00' }], topeCredito: 800000,
  }
  const ACTUALES = { ...SIN_CAMBIOS, email: 'nuevo@kiosco.com', nombreContacto: 'Nuevo contacto', direccion: 'Calle nueva 1', localidad: 'Ensenada', horario: NUEVO.horario }

  it('hoja: lo no tocado viaja como está guardado ahora y el tope ajeno no se pisa', async () => {
    const llega = conRefetch(<HojaEditarCliente id="c1" paso="contacto" onClose={jest.fn()} />)
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '221 555-0000')
    await llega(NUEVO)
    expect(await cuerpoEnviado()).toStrictEqual({ ...ACTUALES, telefono: '221 555-0000' })
  })

  it('formulario completo: lo no tocado viaja como está guardado ahora', async () => {
    const llega = conRefetch(<ClienteForm id="c1" />)
    fireEvent.changeText(await screen.findByDisplayValue('1146582291'), '221 555-0000')
    await llega(NUEVO)
    fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(put.mock.calls[0]![1]).toStrictEqual({ ...ACTUALES, telefono: '221 555-0000' })
  })
})
