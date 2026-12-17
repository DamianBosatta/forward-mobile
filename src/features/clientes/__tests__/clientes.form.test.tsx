import React from 'react'
import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'
import { ClienteForm } from '@/features/clientes/components/ClienteForm'
// The legacy single-page form (edit, and the engine rules of the alta): the route now opens the step-by-step alta.
const ClienteFormScreen = () => <ClienteForm id={(useLocalSearchParams() as { id?: string }).id} />
import { api } from '@/core/api/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { sociosKeys } from '@/libs/api-client/socios'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { clienteDeLista, conPermisos, renderConQuery } from '../__testing__/ayuda'

const mockReplace = jest.fn()
let mockId: string | undefined
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: mockReplace }),
  useLocalSearchParams: () => ({ id: mockId }),
}))
jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}))
jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn(), post: jest.fn(), put: jest.fn() }, API_URL: '' }))

const post = api.post as jest.Mock
const put = api.put as jest.Mock
const SIN_CAP = [{ module: 'MOD_CLIENTES', canRead: true, canCreate: true, canUpdate: true }]
const CON_CAP = [...SIN_CAP, { module: 'CAP_AUTORIZAR_VENTA', canRead: true }]

async function completarAlta() {
  fireEvent.changeText(screen.getByLabelText('Dirección de entrega'), 'Av. del Valle 89')
  fireEvent.changeText(screen.getByLabelText('Nombre del local'), 'Kiosco Chela')
  fireEvent.changeText(screen.getByLabelText('Contacto'), 'Chela')
  fireEvent.changeText(screen.getByLabelText('Teléfono'), '1146582291')
  fireEvent.changeText(screen.getByLabelText(/Razón social/), 'Graciela Ruiz')
  fireEvent.changeText(screen.getByLabelText('CUIT'), '30-71234567-1')
}

beforeEach(() => {
  jest.clearAllMocks()
  mockId = undefined
  post.mockResolvedValue('nuevo-id')
  put.mockResolvedValue(true)
})

it('un alta completa se guarda como siempre y abre la ficha', async () => {
  conPermisos(SIN_CAP)
  renderConQuery(<ClienteFormScreen />)

  await completarAlta()
  await userEvent.press(screen.getByRole('button', { name: 'Guardar' }))

  await waitFor(() => expect(post).toHaveBeenCalled())
  const body = post.mock.calls[0][1]
  expect(body).toMatchObject({ tipoRaw: 0, direccion: 'Av. del Valle 89', nombreFantasia: 'Kiosco Chela', nombreContacto: 'Chela' })
  expect(body.condicionesPagoCliente).toEqual([{ tipo: 'Contado', predeterminada: true }])
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/(tabs)/socios/[id]', params: { id: 'nuevo-id' } })
})

it('un CUIT que no cierra se marca en el campo con la ayuda del alta provisoria y frena el guardado, como en la web', async () => {
  conPermisos(SIN_CAP)
  renderConQuery(<ClienteFormScreen />)

  fireEvent.changeText(screen.getByLabelText('CUIT'), '30-7123456')
  expect(screen.getByText('Revisá el CUIT: no es válido.')).toBeTruthy()
  expect(screen.getByText('Si todavía no lo tenés, dejalo vacío y guardalo como alta provisoria.')).toBeTruthy()

  await completarAlta()
  fireEvent.changeText(screen.getByLabelText('CUIT'), '30-7123456')
  await userEvent.press(screen.getByRole('button', { name: 'Guardar' }))
  expect(await screen.findByText('Revisá los datos marcados en rojo.')).toBeTruthy()
  expect(post).not.toHaveBeenCalled()
})

it('un CUIT incompleto dice cuántos dígitos faltan (regla compartida cuitDigitosFaltantes)', () => {
  conPermisos(SIN_CAP)
  renderConQuery(<ClienteFormScreen />)

  fireEvent.changeText(screen.getByLabelText('CUIT'), '30-7123456')
  expect(screen.getByText('El CUIT tiene 11 dígitos: faltan 2')).toBeTruthy()
  fireEvent.changeText(screen.getByLabelText('CUIT'), '30-71234567')
  expect(screen.getByText('El CUIT tiene 11 dígitos: falta 1')).toBeTruthy()
})

it('un CUIT de 11 dígitos que no cierra no dice "faltan": ya tiene los once', () => {
  conPermisos(SIN_CAP)
  renderConQuery(<ClienteFormScreen />)

  fireEvent.changeText(screen.getByLabelText('CUIT'), '20-12345678-9')
  expect(screen.getByText('Revisá el CUIT: no es válido.')).toBeTruthy()
  expect(screen.queryByText(/El CUIT tiene 11 dígitos/)).toBeNull()
})

it('un CUIT válido o vacío no muestra el error', async () => {
  conPermisos(SIN_CAP)
  renderConQuery(<ClienteFormScreen />)

  expect(screen.queryByText('Revisá el CUIT: no es válido.')).toBeNull()
  fireEvent.changeText(screen.getByLabelText('CUIT'), '20-12345678-6')
  expect(screen.queryByText('Revisá el CUIT: no es válido.')).toBeNull()
})

it('la condición de pago se elige y viaja al servidor como lista', async () => {
  conPermisos(CON_CAP)
  renderConQuery(<ClienteFormScreen />)

  await completarAlta()
  await userEvent.press(screen.getByRole('radio', { name: 'Días desde la entrega, condición 1' }))
  fireEvent.changeText(screen.getByLabelText('Días'), '15')
  await userEvent.press(screen.getByRole('button', { name: 'Guardar' }))

  await waitFor(() => expect(post).toHaveBeenCalled())
  expect(post.mock.calls[0][1].condicionesPagoCliente).toEqual([{ tipo: 'DiasDesdeEntrega', dias: 15, predeterminada: true }])
})

it('si el servidor rechaza, se ve su mensaje con el detalle', async () => {
  conPermisos(SIN_CAP)
  post.mockRejectedValue(Object.assign(new Error('Datos inválidos.'), { errors: ['El teléfono es obligatorio en clientes.'] }))
  renderConQuery(<ClienteFormScreen />)

  await completarAlta()
  await userEvent.press(screen.getByRole('button', { name: 'Guardar' }))

  expect(await screen.findByText('Datos inválidos.\nEl teléfono es obligatorio en clientes.')).toBeTruthy()
  expect(mockReplace).not.toHaveBeenCalled()
})

it('al editar, carga los datos y devuelve el horario cargado como franjas por día', async () => {
  conPermisos(SIN_CAP)
  mockId = 'c1'
  const horario = [{ dia: 1, desde: '08:00', hasta: '12:00', esValida: true }]
  ;(api.get as jest.Mock).mockResolvedValue({ ...clienteDeLista(), horario, condicionesDeCompraFaltantes: [] })
  renderConQuery(<ClienteFormScreen />)

  await waitFor(() => expect(screen.getByLabelText('Nombre del local').props.value).toBe('Kiosco Chela'))
  await userEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }))

  await waitFor(() => expect(put).toHaveBeenCalled())
  expect(put.mock.calls[0][0]).toBe('/api/v1/socios-comerciales/c1')
  expect(put.mock.calls[0][1]).toMatchObject({ id: 'c1', nombreContacto: 'Chela', horario: [{ dia: 1, desde: '08:00', hasta: '12:00' }] })
})

describe('edición: el detalle manda', () => {
  const detalle = (extra = {}) => ({ ...clienteDeLista(), horario: [], condicionesDeCompraFaltantes: [], ...extra })
  const conCliente = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    render(<QueryClientProvider client={qc}><ClienteFormScreen /></QueryClientProvider>)
    return qc
  }

  it('si el detalle no carga, muestra el error con Reintentar y no deja guardar en blanco', async () => {
    conPermisos(SIN_CAP)
    mockId = 'c1'
    ;(api.get as jest.Mock).mockRejectedValue(new Error('No tenés acceso a este cliente.'))
    renderConQuery(<ClienteFormScreen />)

    expect(await screen.findByText('No tenés acceso a este cliente.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull()
    expect(put).not.toHaveBeenCalled()

    ;(api.get as jest.Mock).mockResolvedValue(detalle())
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(screen.getByLabelText('Nombre del local').props.value).toBe('Kiosco Chela'))
  })

  it('un refetch posterior no pisa lo que el usuario tipeó', async () => {
    conPermisos(SIN_CAP)
    mockId = 'c1'
    ;(api.get as jest.Mock).mockResolvedValue(detalle())
    const qc = conCliente()
    await waitFor(() => expect(screen.getByLabelText('Nombre del local').props.value).toBe('Kiosco Chela'))

    fireEvent.changeText(screen.getByLabelText('Nombre del local'), 'Mi cambio')
    ;(api.get as jest.Mock).mockResolvedValue(detalle({ nombreFantasia: 'Otro del servidor' }))
    await act(async () => { await qc.invalidateQueries({ queryKey: sociosKeys.all }) })
    await act(async () => { await new Promise(r => setTimeout(r, 20)) })
    expect(screen.getByLabelText('Nombre del local').props.value).toBe('Mi cambio')
  })

  it('al guardar manda el horario recién traído, no el del caché viejo', async () => {
    conPermisos(SIN_CAP)
    mockId = 'c1'
    const viejo = [{ dia: 1, desde: '08:00', hasta: '12:00', esValida: true }]
    const nuevo = [{ dia: 2, desde: '09:00', hasta: '13:00', esValida: true }]
    ;(api.get as jest.Mock).mockResolvedValue(detalle({ horario: nuevo, nombreFantasia: 'Fresco' }))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    qc.setQueryData(sociosKeys.detail('c1'), detalle({ horario: viejo, nombreFantasia: 'Viejo' }))
    render(<QueryClientProvider client={qc}><ClienteFormScreen /></QueryClientProvider>)

    await waitFor(() => expect(screen.getByLabelText('Nombre del local').props.value).toBe('Fresco'))
    await userEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }))

    await waitFor(() => expect(put).toHaveBeenCalled())
    expect(put.mock.calls[0][1].horario).toEqual([{ dia: 2, desde: '09:00', hasta: '13:00' }])
  })

  it('con detalle en caché y el refetch fallido, muestra el error con Reintentar y no deja guardar el viejo', async () => {
    conPermisos(SIN_CAP)
    mockId = 'c1'
    ;(api.get as jest.Mock).mockRejectedValue(new Error('Sin conexión.'))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    qc.setQueryData(sociosKeys.detail('c1'), detalle({ nombreFantasia: 'Viejo' }))
    render(<QueryClientProvider client={qc}><ClienteFormScreen /></QueryClientProvider>)

    expect(await screen.findByText('Sin conexión.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull()
    expect(screen.queryByLabelText('Nombre del local')).toBeNull()
    expect(put).not.toHaveBeenCalled()
  })
})

describe('D7: dirección, razón social y CUIT solo los cambia un administrador (regla de la web)', () => {
  const AVISO = 'La dirección, la razón social y el CUIT los cambia un administrador: pedilo con «Pedir cambio» en la ficha del cliente.'
  const comoRol = (roles: string[]) =>
    useAuthStore.setState({ user: { id: 'u1', username: 'x', email: 'x@x.com', roles, permissions: SIN_CAP } as never })
  const editable = (label: string) => screen.getByLabelText(label).props.editable !== false

  beforeEach(() => {
    mockId = 'c1'
    ;(api.get as jest.Mock).mockResolvedValue({ ...clienteDeLista(), horario: [], condicionesDeCompraFaltantes: [] })
  })

  it('un no administrador edita el resto pero no los tres campos sensibles, y se le dice por qué', async () => {
    comoRol(['Empleado'])
    renderConQuery(<ClienteFormScreen />)

    await waitFor(() => expect(screen.getByLabelText('Nombre del local').props.value).toBe('Kiosco Chela'))
    // Propuesta "Clientes como venta" (frame 19): ya no son campos atenuados sino filas bloqueadas, sin caja para tipear.
    expect(screen.queryByLabelText('Dirección de entrega')).toBeNull()
    expect(screen.queryByLabelText('CUIT')).toBeNull()
    expect(screen.queryByLabelText('Razón social')).toBeNull()
    expect(screen.getByLabelText('Dirección de entrega: Av. del Valle 89')).toBeTruthy()
    expect(screen.getByLabelText('CUIT: 27-24389156-3')).toBeTruthy()
    expect(screen.getByLabelText('Razón social: Graciela Ruiz')).toBeTruthy()
    expect(editable('Nombre del local')).toBe(true)
    expect(editable('Teléfono')).toBe(true)
    expect(screen.getByText(AVISO)).toBeTruthy()
  })

  it('un administrador edita todo y no ve el aviso', async () => {
    comoRol(['Administrador'])
    renderConQuery(<ClienteFormScreen />)

    await waitFor(() => expect(screen.getByLabelText('Nombre del local').props.value).toBe('Kiosco Chela'))
    expect(editable('Dirección de entrega')).toBe(true)
    expect(editable('CUIT')).toBe(true)
    expect(editable('Razón social')).toBe(true)
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  it('en el alta nadie tiene nada bloqueado', async () => {
    mockId = undefined
    comoRol(['Empleado'])
    renderConQuery(<ClienteFormScreen />)

    expect(editable('Dirección de entrega')).toBe(true)
    expect(editable('CUIT')).toBe(true)
    expect(editable('Razón social')).toBe(true)
    expect(screen.queryByText(AVISO)).toBeNull()
  })
})

describe('alta de cliente: ejemplo de CUIT y marca de obligatorio (MC-18)', () => {
  it('el ejemplo del CUIT se muestra con guiones', () => {
    conPermisos(SIN_CAP)
    renderConQuery(<ClienteFormScreen />)
    expect(screen.getByLabelText('CUIT').props.placeholder).toBe('20-12345678-9')
  })

  it('en un alta no provisoria los cinco campos que la web exige y la razón social (la exige el servidor) llevan "obligatorio"; el email no', () => {
    conPermisos(SIN_CAP)
    renderConQuery(<ClienteFormScreen />)
    expect(screen.getAllByText(/obligatorio/)).toHaveLength(6)
  })

  it('en alta provisoria solo queda marcada la razón social: el servidor la pide igual', async () => {
    conPermisos(SIN_CAP)
    renderConQuery(<ClienteFormScreen />)
    await userEvent.press(screen.getByRole('switch', { name: /Alta provisoria/ }))
    expect(screen.getAllByText(/obligatorio/)).toHaveLength(1)
  })
})
