import React from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { crearQueryClient } from '@/core/query/queryClient'
import { ventasKeys } from '@/libs/api-client/ventas'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { DetalleAutorizacion } from '../components/DetalleAutorizacion'

/**
 * Quien solo tiene CAP_AUTORIZAR_VENTA lee el detalle mientras la venta espera; una vez decidida, el servidor le responde
 * 404 y `crearQueryClient` tira el dato. La decisión salió bien: tiene que volver a la bandeja, no quedar en un error.
 */
jest.mock('@/core/query/persistConfig', () => ({ registrarClienteParaRestaurar: jest.fn(), mmkvPersister: { removeClient: jest.fn() } }))
const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: (url: string, body: unknown) => mockPost(url, body) },
}))
const mockBack = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: mockBack }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false, isLarge: false }) }))

const VENTA = {
  venta: {
    id: 'v1', codigoPedido: 'A00428', estado: 9, version: 42, clienteNombre: 'Gral. Paz 10450', vendedorNombre: 'Lucía Ferreyra',
    totalAmount: 1000, subtotalBrutoAmount: 1000, montoDescuentoAmount: 0, cargoFleteAmount: 0,
    motivoPendienteAutorizacion: 1, motivoVentaSinStock: null, gananciaBrutaAmount: null, margenBrutoPorcentaje: null,
  },
  detalles: [{ id: 'd1', productoNombre: 'Detergente', cantidad: 2, precioUnitario: 500, subtotal: 1000, porcentajeDescuentoItem: 0 }],
}
const noEncontrada = () => Object.assign(new Error('Venta no encontrada'), { status: 404 })
const ERROR = /no encontrada|No se pudo cargar la venta/

let decidida: boolean
let soltarBandeja: () => void
let qc: ReturnType<typeof crearQueryClient>

beforeEach(() => {
  jest.clearAllMocks()
  decidida = false
  soltarBandeja = () => {}
  useAuthStore.setState({ user: { id: 'u1', username: 'marina', roles: [], permissions: [{ module: 'CAP_AUTORIZAR_VENTA', canRead: true }, { module: 'MOD_VENTAS', canUpdate: true }] } } as never)
  mockPost.mockImplementation(async () => { decidida = true; return true })
  mockGet.mockImplementation((url: string) => {
    if (url.endsWith('pendientes-autorizacion')) return decidida ? new Promise((listo) => { soltarBandeja = () => listo([]) }) : Promise.resolve([])
    return decidida ? Promise.reject(noEncontrada()) : Promise.resolve(VENTA)
  })
  qc = crearQueryClient({ retry: false })
})
afterEach(() => qc.clear())

const asentar = () => act(async () => { await new Promise((r) => setTimeout(r, 50)) })
const pintar = () => render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
const detalle = () => qc.getQueryState(ventasKeys.detail('v1'))

async function abrirHoja(accion: 'Autorizar' | 'Rechazar') {
  pintar()
  await userEvent.press(await screen.findByRole('button', { name: accion }))
  const hoja = within(await screen.findByLabelText(`${accion} venta`))
  if (accion === 'Rechazar') await userEvent.type(hoja.getByLabelText(/Motivo del rechazo/), 'Sin stock')
  await waitFor(() => expect(hoja.getByRole('button', { name: accion }).props.accessibilityState.disabled).toBeFalsy())
  return hoja
}

describe('La venta decidida deja de poder leerse', () => {
  it.each([['Autorizar', 'autorizar'], ['Rechazar', 'rechazar-autorizacion']] as const)('%s: con el detalle en 404 y la bandeja todavía en camino vuelve a la bandeja, sin error', async (accion, ruta) => {
    const hoja = await abrirHoja(accion)
    await userEvent.press(hoja.getByRole('button', { name: accion }))
    await asentar()
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(mockPost.mock.calls[0][0]).toBe(`/api/v1/Ventas/v1/${ruta}`)
    // El detalle ya fue rechazado y la bandeja no llegó: la decisión sigue terminando.
    expect([detalle()?.status, detalle()?.data]).toEqual(['error', undefined])
    expect(screen.queryByText(ERROR)).toBeNull()
    expect(mockBack).not.toHaveBeenCalled()

    await act(async () => { soltarBandeja() })
    await asentar()
    expect(mockBack).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(ERROR)).toBeNull()
  })

  it.each([['con el detalle abierto', false], ['con la hoja abierta sin confirmar', true]])('sin decisión enviada, un 404 cierra el detalle: %s', async (_caso, conHoja) => {
    if (conHoja) await abrirHoja('Autorizar')
    else { pintar(); await screen.findByRole('button', { name: 'Autorizar' }) }
    decidida = true
    await act(async () => { void qc.refetchQueries({ queryKey: ventasKeys.detail('v1') }) })
    await asentar()
    expect(screen.getByText(ERROR)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Autorizar' })).toBeNull()
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('si la decisión falla y la venta ya no se puede leer, el detalle se cierra', async () => {
    const hoja = await abrirHoja('Autorizar')
    let fallar: () => void = () => {}
    mockPost.mockImplementation(() => new Promise((_listo, rechazar) => { fallar = () => rechazar(Object.assign(new Error('Falla'), { status: 500 })) }))
    await userEvent.press(hoja.getByRole('button', { name: 'Autorizar' }))
    decidida = true
    await act(async () => { void qc.refetchQueries({ queryKey: ventasKeys.detail('v1') }) })
    await asentar()
    expect(screen.queryByText(ERROR)).toBeNull()
    await act(async () => { fallar() })
    await asentar()
    expect(screen.getByText(ERROR)).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()
  })
})
