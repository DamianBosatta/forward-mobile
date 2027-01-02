import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { QueryClientProvider, focusManager, onlineManager, type QueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { crearQueryClient } from '@/core/query/queryClient'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { clienteDeLista } from '@/features/clientes/__testing__/ayuda'
import { HojaEditarProveedor } from '@/features/proveedores/components/HojaEditarProveedor'
import { HojaEditarCliente } from '@/features/clientes/components/HojaEditarCliente'

const mockShow = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }), router: { back: jest.fn() } }))
jest.mock('expo-router/react-navigation', () => ({ useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []), usePreventRemove: () => jest.fn() }))
jest.mock('@/core/ui/Toast', () => ({ useToast: () => ({ show: mockShow }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn(), put: jest.fn() }, API_URL: '', ApiError: class ApiError extends Error {} }))

const get = api.get as jest.Mock
const put = api.put as jest.Mock
type Registro = Record<string, unknown>

const BASE = {
  ...clienteDeLista(), cuit: '30-71234567-1', condicionIva: 'Monotributista', email: 'viejo@x.com', telefono: '1145550000', direccion: 'Ruta 2 km 40',
  nombreFantasia: 'Sur', nombreContacto: 'Marta', localidad: 'Berisso', razonSocial: 'Vieja SRL', horario: [], franjaEntrega: [],
  puedeEditar: true, puedeEditarCondicionesPago: true, condicionesDeCompraFaltantes: [],
}
/** Lo que otra persona guardó mientras la hoja estaba abierta. */
const AJENO: Registro = {
  email: 'nuevo@x.com', nombreContacto: 'Raul', direccion: 'Calle 7 1234', localidad: 'Ensenada', razonSocial: 'Nueva SRL',
  condicionIva: 'Responsable Inscripto', nombreFantasia: 'Nuevo',
}
const TIPOS = {
  cliente: {
    Hoja: HojaEditarCliente,
    base: { ...BASE, id: 'c1', condicionesPagoCliente: [{ tipo: 'Contado', predeterminada: true }], topeCredito: 500000 } as Registro,
    ajeno: { ...AJENO, topeCredito: 800000, condicionesPagoCliente: [{ tipo: 'DiasDesdeFactura', dias: 60, predeterminada: true }], horario: [{ dia: 5, desde: '08:00', hasta: '12:00' }] } as Registro,
  },
  proveedor: {
    Hoja: HojaEditarProveedor,
    base: { ...BASE, id: 'p1', tipo: 'Proveedor', condicionPago: { tipo: 'DiasDesdeFactura', dias: 30 } } as Registro,
    ajeno: { ...AJENO, condicionPago: { tipo: 'DiasDesdeFactura', dias: 60 }, franjaEntrega: [{ dia: 5, desde: '08:00', hasta: '12:00' }] } as Registro,
  },
}

let qc: QueryClient
let servidor: Registro
const esperar = (ms = 50) => act(async () => { await new Promise(r => setTimeout(r, ms)) })
const senal = (hay: boolean) => act(async () => { onlineManager.setOnline(hay); await new Promise(r => setTimeout(r, 50)) })

/** Lo de la otra persona que el último pedido volvería a su valor viejo; un campo ausente es «no tocar». */
const pisados = (ajeno: Registro) => {
  const cuerpo = put.mock.calls.at(-1)![1] as Registro
  return Object.keys(ajeno).filter(k => cuerpo[k] !== undefined && JSON.stringify(cuerpo[k]) !== JSON.stringify(ajeno[k]))
}

beforeEach(() => {
  jest.clearAllMocks()
  get.mockImplementation(async () => JSON.parse(JSON.stringify(servidor)))
  put.mockImplementation(async (_url: string, cuerpo: Registro) => { servidor = { ...servidor, ...JSON.parse(JSON.stringify(cuerpo)) }; return 'ok' })
  useAuthStore.setState({ user: { id: 'u1', username: 'a', email: 'a@x.com', roles: ['Administrador'], permissions: [
    { module: 'MOD_PROVEEDORES', canRead: true, canUpdate: true }, { module: 'MOD_CLIENTES', canRead: true, canUpdate: true }, { module: 'CAP_AUTORIZAR_VENTA', canRead: true },
  ] } as never })
})
afterEach(async () => { await act(async () => { onlineManager.setOnline(true); focusManager.setFocused(undefined) }); qc?.clear() })

describe.each(['cliente', 'proveedor'] as const)('hoja corta de %s: guarda sobre lo que hay en el servidor', tipo => {
  const { Hoja, base, ajeno } = TIPOS[tipo]
  const onClose = jest.fn()

  const abrirYCambiarTelefono = async (extra: Registro = {}) => {
    servidor = { ...base, ...extra }
    qc = crearQueryClient({ retry: false })
    render(<QueryClientProvider client={qc}><Hoja id={base.id as string} paso="contacto" onClose={onClose} /></QueryClientProvider>)
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '221')
  }
  const tocar = (nombre: string) => fireEvent.press(screen.getByRole('button', { name: nombre }))

  it('otra persona guardó y el teléfono no se enteró: solo cambia lo tocado', async () => {
    await abrirYCambiarTelefono()
    servidor = { ...servidor, ...ajeno }
    tocar('Guardar')
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect((put.mock.calls[0]![1] as Registro).telefono).toBe('221')
    expect(pisados(ajeno)).toEqual([])
  })

  it('si no se puede leer lo guardado, no manda nada y avisa', async () => {
    await abrirYCambiarTelefono()
    get.mockRejectedValue(Object.assign(new Error('No responde'), { status: 500 }))
    tocar('Guardar')
    expect(await screen.findByText('No responde')).toBeTruthy()
    expect(put).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('un guardado rechazado se repite sobre lo nuevo', async () => {
    await abrirYCambiarTelefono()
    put.mockRejectedValueOnce(new Error('rechazado'))
    tocar('Guardar')
    await screen.findByText('rechazado')
    servidor = { ...servidor, ...ajeno }
    tocar('Guardar')
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2))
    expect(pisados(ajeno)).toEqual([])
  })

  it('sin señal falla en el acto; al guardar de nuevo sale sobre lo que hay entonces', async () => {
    await abrirYCambiarTelefono()
    await senal(false)
    get.mockRejectedValueOnce(new TypeError('Network request failed'))
    tocar('Guardar')
    expect(await screen.findByText(/sin conexión/i)).toBeTruthy()
    expect(screen.getByLabelText('Teléfono').props.value).toBe('221')
    servidor = { ...servidor, ...ajeno }
    await senal(true)
    expect(put).not.toHaveBeenCalled()
    tocar('Guardar')
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(servidor.telefono).toBe('221')
    expect(pisados(ajeno)).toEqual([])
  })

  it('mientras guarda los campos no cambian', async () => {
    await abrirYCambiarTelefono()
    let contestar: () => void = () => undefined
    get.mockImplementationOnce(() => new Promise(r => { contestar = () => r(JSON.parse(JSON.stringify(servidor))) }))
    tocar('Guardar')
    await esperar()
    fireEvent.changeText(screen.getByLabelText('Teléfono'), '333')
    await esperar()
    expect(screen.getByLabelText('Teléfono').props.value).toBe('221')
    await act(async () => { contestar() })
    await waitFor(() => expect(servidor.telefono).toBe('221'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('un horario viejo con franjas pisadas no frena guardar otro dato, y vuelve como estaba', async () => {
    const pisado = [{ dia: 1, desde: '08:00', hasta: '12:00' }, { dia: 1, desde: '10:00', hasta: '14:00' }]
    await abrirYCambiarTelefono({ horario: pisado, franjaEntrega: pisado })
    tocar('Guardar')
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    const cuerpo = put.mock.calls[0]![1] as Registro
    expect(cuerpo.telefono).toBe('221')
    expect(cuerpo.horario).toEqual(pisado)
    if (tipo === 'proveedor') expect(cuerpo.franjaEntrega).toEqual(pisado)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
