import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { themeColors } from '@/libs/theme'
import { DetalleAutorizacion } from '../components/DetalleAutorizacion'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: jest.fn() },
}))
let mockModo: 'light' | 'dark' = 'light'
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false, isLarge: false }) }))
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockModo }))

const det = (id: string, productoId: string, nombre: string, marca: string, codigo: string, cantidad: number) => ({
  id, productoId, productoNombre: nombre, marca, codigoPropio: codigo, cantidad, precioUnitario: 1000, subtotal: cantidad * 1000, porcentajeDescuentoItem: 0,
})
const venta = (flags: number, detalleMotivos: object[]) => ({
  venta: { id: 'v1', codigoPedido: 'V-4512', estado: 9, version: 1, clienteNombre: 'Av. Colón 2350', vendedorNombre: 'Gastón', totalAmount: 486300, subtotalBrutoAmount: 486300, montoDescuentoAmount: 0, cargoFleteAmount: 0, motivoPendienteAutorizacion: flags, gananciaBrutaAmount: null, margenBrutoPorcentaje: null },
  detalles: [
    det('d1', 'p1', 'Aerosol Espugnela 250 ml', 'Saphirus', 'SAP-1042', 24),
    det('d2', 'p2', 'Difusor Bamboo', 'Saphirus', 'SAP-2210', 6),
    det('d3', 'p3', 'Sahumerio Palo Santo', 'Ambientes Zen', 'AZ-0087', 12),
    det('d4', 'p4', 'Jabón líquido', 'Lola', 'LO-1', 2),
    det('d5', 'p5', 'Vela de soja', 'Lola', 'LO-2', 3),
  ],
  detalleMotivos,
})
const CON_PROBLEMAS = venta(1 | 2, [
  { motivo: 'StockInsuficiente', texto: 'Falta stock Aerosol', productoId: 'p1', cantidadFaltante: 16 },
  { motivo: 'StockInsuficiente', texto: 'Sin stock Difusor', productoId: 'p2', cantidadFaltante: 6 },
  { motivo: 'MargenPorDebajoDelMinimo', texto: 'Margen Sahumerio', detalleId: 'd3', productoId: 'p3', precioEfectivo: 1180, precioMinimo: 1350 },
])
const SOLO_VENTA = venta(16, [{ motivo: 'ClienteConDeudaVencida', texto: 'El cliente tiene deuda vencida' }])

function pintar(v: object) {
  useAuthStore.setState({ user: { id: 'u1', username: 'm', roles: [], permissions: [{ module: 'MOD_VENTAS', canRead: true, canUpdate: true }, { module: 'CAP_AUTORIZAR_VENTA', canRead: true }] } } as never)
  mockGet.mockImplementation((url: string) => Promise.resolve(url.endsWith('autorizacion-preview') ? { ventaId: 'v1', totalSacrificio: 0, valorStockLiberado: 0, items: [] } : v))
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
}

describe.each(['light', 'dark'] as const)('Productos con problema (%s)', (modo) => {
  beforeEach(() => { jest.clearAllMocks(); mockModo = modo })

  it('lista solo las líneas con conflicto, con marca, nombre y código', async () => {
    pintar(CON_PROBLEMAS)
    expect(await screen.findByText('Productos con problema (3)')).toBeTruthy()
    const linea = within(screen.getByTestId('linea-con-problema-d1'))
    expect(linea.getByText('Saphirus')).toBeTruthy()
    expect(linea.getByText('Aerosol Espugnela 250 ml')).toBeTruthy()
    expect(linea.getByLabelText('Código SAP-1042')).toBeTruthy()
    expect(screen.queryByText('Jabón líquido')).toBeNull()
    expect(screen.queryByText('Vela de soja')).toBeNull()
  })

  it('"N sin problema · Ver" despliega las demás y se vuelven a ocultar', async () => {
    pintar(CON_PROBLEMAS)
    await screen.findByText('2 sin problema')
    await userEvent.press(screen.getByTestId('ver-sin-problema'))
    expect(screen.getByText('Jabón líquido')).toBeTruthy()
    expect(screen.getByText('Vela de soja')).toBeTruthy()
    await userEvent.press(screen.getByTestId('ver-sin-problema'))
    expect(screen.queryByText('Jabón líquido')).toBeNull()
  })

  it('stock: chip rojo con texto y los números "Pidió · hay · faltan"; sin stock cuando hay 0', async () => {
    pintar(CON_PROBLEMAS)
    const falta = within(await screen.findByTestId('linea-con-problema-d1'))
    expect(falta.getByText('Falta stock')).toBeTruthy()
    expect(falta.getByText('Pidió 24 · hay 8 · faltan 16')).toBeTruthy()
    const sin = within(screen.getByTestId('linea-con-problema-d2'))
    expect(sin.getByText('Sin stock')).toBeTruthy()
    expect(sin.getByText('Pidió 6 · hay 0 · faltan 6')).toBeTruthy()
    const franja = screen.getByTestId('linea-con-problema-d1').props.style
    expect(JSON.stringify(franja)).toContain(themeColors[modo].danger)
  })

  it('margen: chip ámbar "Debajo del mínimo" con precio y mínimo', async () => {
    pintar(CON_PROBLEMAS)
    const l = within(await screen.findByTestId('linea-con-problema-d3'))
    expect(l.getByText('Debajo del mínimo')).toBeTruthy()
    expect(l.getByText(/\$ 1\.180,00 · mínimo \$ 1\.350,00 · \$ 170,00 menos por unidad/)).toBeTruthy()
    expect(JSON.stringify(screen.getByTestId('linea-con-problema-d3').props.style)).toContain(themeColors[modo].warning)
  })

  it('solo motivos de la venta: caja informativa y "Ver los N productos", sin lista de problemas', async () => {
    pintar(SOLO_VENTA)
    expect(await screen.findByTestId('sin-producto-con-problema')).toBeTruthy()
    expect(screen.queryByText(/Productos con problema/)).toBeNull()
    expect(screen.queryByText('Jabón líquido')).toBeNull()
    await userEvent.press(screen.getByLabelText('Ver los 5 productos'))
    expect(screen.getByText('Jabón líquido')).toBeTruthy()
  })

  it('sin vínculos (servidor anterior) muestra todas las líneas como antes', async () => {
    pintar(venta(1, [{ motivo: 'StockInsuficiente', texto: 'Falta stock' }]))
    expect(await screen.findByText('Líneas (5)')).toBeTruthy()
    expect(screen.getByText('Vela de soja')).toBeTruthy()
  })
})
