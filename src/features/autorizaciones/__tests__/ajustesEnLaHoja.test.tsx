import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { DetalleAutorizacion } from '../components/DetalleAutorizacion'

/** Lámina "Autorizaciones: solo los productos con problema", sección 3 (teléfono): resumen, detalle y hoja "Revisar y autorizar". */

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: (url: string, body: unknown) => mockPost(url, body) },
}))
let mockModo: 'light' | 'dark' = 'light'
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false, isLarge: false }) }))
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockModo }))

const det = (id: string, productoId: string, nombre: string, marca: string, codigo: string, cantidad: number) => ({
  id, productoId, productoNombre: nombre, marca, codigoPropio: codigo, cantidad, precioUnitario: 1000, subtotal: cantidad * 1000, porcentajeDescuentoItem: 0,
})
const VENTA = {
  venta: { id: 'v1', codigoPedido: 'V-4512', estado: 9, version: 7, clienteId: 'c1', clienteNombre: 'Perfumería Lola', vendedorNombre: 'Gastón Belli', totalAmount: 486300, subtotalBrutoAmount: 486300, montoDescuentoAmount: 0, cargoFleteAmount: 0, motivoPendienteAutorizacion: 1 | 2, motivoVentaSinStock: 'Lo repone el proveedor el jueves', gananciaBrutaAmount: 1000, margenBrutoPorcentaje: 20 },
  detalles: [
    det('d1', 'p1', 'Aerosol Espugnela 250 ml', 'Saphirus', 'SAP-1042', 24),
    det('d2', 'p2', 'Difusor Bamboo', 'Saphirus', 'SAP-2210', 6),
    det('d3', 'p3', 'Sahumerio Palo Santo', 'Ambientes Zen', 'AZ-0087', 12),
    det('d4', 'p4', 'Jabón líquido', 'Lola', 'LO-1', 2),
  ],
  detalleMotivos: [
    { motivo: 'StockInsuficiente', texto: 'Falta stock Aerosol', productoId: 'p1', cantidadFaltante: 16 },
    { motivo: 'StockInsuficiente', texto: 'Sin stock Difusor', productoId: 'p2', cantidadFaltante: 6 },
    { motivo: 'MargenPorDebajoDelMinimo', texto: 'Margen Sahumerio', detalleId: 'd3', productoId: 'p3', precioEfectivo: 1180, precioMinimo: 1350 },
  ],
}
const PENDIENTES = [{ id: 'v1', direccionCliente: 'Av. Colón 2350, Mar del Plata', nombreFantasiaCliente: 'Perfumería Lola', fechaPendiente: new Date().toISOString() }]
const PREVIEW = { ventaId: 'v1', totalSacrificio: 0, valorStockLiberado: 0, costoTotal: 100, items: [{ detalleId: 'd3', productoId: 'p3', productoNombre: 'Sahumerio Palo Santo', cantidad: 12, precioEfectivo: 1180, precioMinimoRentable: 1350, aporteOverhead: 5, sacrificio: 170 }] }
const SOCIO = { id: 'c1', condicionPago: 'Contado', puedeVerSaldo: true, saldoAmount: 0 }

function pintar() {
  useAuthStore.setState({ user: { id: 'u1', username: 'm', roles: [], permissions: ['MOD_VENTAS', 'CAP_AUTORIZAR_VENTA', 'CAP_VER_COSTOS', 'MOD_CLIENTES', 'MOD_CC'].map((module) => ({ module, canRead: true, canUpdate: module === 'MOD_VENTAS' })) } } as never)
  mockGet.mockImplementation((url: string) => Promise.resolve(
    url.endsWith('autorizacion-preview') ? PREVIEW : url.endsWith('pendientes-autorizacion') ? PENDIENTES : url.includes('socios') ? SOCIO : VENTA))
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
}
const abrirHoja = async () => {
  await userEvent.press(await screen.findByRole('button', { name: 'Revisar y autorizar' }))
  return within(screen.getByLabelText('Autorizar venta'))
}

describe.each(['light', 'dark'] as const)('Autorizar venta, teléfono (%s)', (modo) => {
  beforeEach(() => { jest.clearAllMocks(); mockModo = modo; mockPost.mockResolvedValue(true) })

  it('el resumen de arriba: dirección, cliente · vendedor, "N productos" y el total', async () => {
    pintar()
    // La dirección sale de la fila de la bandeja, que llega aparte del detalle.
    await screen.findByText('Av. Colón 2350, Mar del Plata')
    const resumen = within(screen.getByTestId('resumen-autorizacion'))
    expect(resumen.getByText('Av. Colón 2350, Mar del Plata')).toBeTruthy()
    expect(resumen.getByText(/^Perfumería Lola · Gastón Belli/)).toBeTruthy()
    expect(resumen.getByText('4 productos')).toBeTruthy()
    expect(resumen.getByLabelText('Total: $ 486.300,00')).toBeTruthy()
  })

  it('entre "Por qué espera" y los productos no hay tarjetas de Cliente, Rentabilidad ni "Debajo del mínimo": quedan plegadas', async () => {
    pintar()
    await screen.findByText('Productos con problema (3)')
    expect(screen.queryByTestId('bloque-cliente')).toBeNull()
    expect(screen.queryByTestId('bloque-costos')).toBeNull()
    expect(screen.queryByTestId('bloque-piso')).toBeNull()
    expect(screen.getByRole('button', { name: 'Ver la cuenta del cliente' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ver la rentabilidad' })).toBeTruthy()
  })

  it('las cantidades no se editan en el detalle', async () => {
    pintar()
    await screen.findByText('Productos con problema (3)')
    expect(screen.queryByLabelText(/^Cantidad de /)).toBeNull()
  })

  it('la hoja lista las líneas con problema con marca y código, y deja las demás plegadas', async () => {
    pintar()
    const hoja = await abrirHoja()
    const linea = within(hoja.getByTestId('ajuste-d1'))
    expect(linea.getByText('Saphirus')).toBeTruthy()
    expect(linea.getByLabelText('Código SAP-1042')).toBeTruthy()
    expect(linea.getByText(/Falta stock · Pidió 24 · hay 8 · faltan 16/)).toBeTruthy()
    expect(hoja.getByTestId('ajuste-d3')).toBeTruthy()
    expect(hoja.queryByTestId('ajuste-d4')).toBeNull()
    await userEvent.press(hoja.getByTestId('ajuste-ver-sin-problema'))
    expect(hoja.getByTestId('ajuste-d4')).toBeTruthy()
  })

  it('"Dejar en N" solo donde hay algo de stock; "Quitar" en todas', async () => {
    pintar()
    const hoja = await abrirHoja()
    expect(within(hoja.getByTestId('ajuste-d1')).getByRole('button', { name: 'Dejar Aerosol Espugnela 250 ml en 8' })).toBeTruthy()
    expect(within(hoja.getByTestId('ajuste-d2')).queryByText(/Dejar en/)).toBeNull() // hay 0
    expect(within(hoja.getByTestId('ajuste-d3')).queryByText(/Dejar en/)).toBeNull() // no es de stock
    for (const id of ['d1', 'd2', 'd3']) expect(within(hoja.getByTestId(`ajuste-${id}`)).getByText('Quitar')).toBeTruthy()
  })

  it('con cambios el botón dice "Autorizar con cambios" y manda los mismos ajustes que la web', async () => {
    pintar()
    const hoja = await abrirHoja()
    expect(hoja.getByRole('button', { name: 'Autorizar' })).toBeTruthy()
    await userEvent.press(hoja.getByRole('button', { name: 'Dejar Aerosol Espugnela 250 ml en 8' }))
    await userEvent.press(hoja.getByRole('button', { name: 'Quitar Difusor Bamboo' }))
    expect(hoja.getByText('24 → 8')).toBeTruthy()
    expect(hoja.getByText('quitado')).toBeTruthy()
    expect(hoja.getByText('Al autorizar, el pedido queda así')).toBeTruthy()

    await userEvent.type(hoja.getByLabelText('Razón para autorizar · obligatoria'), 'Cliente estratégico')
    await userEvent.press(hoja.getByRole('button', { name: 'Autorizar con cambios' }))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/v1/autorizar', {
      ventaId: 'v1', version: 7, razon: 'Cliente estratégico',
      ajustes: [{ ventaDetalleId: 'd1', cantidadNueva: 8 }, { ventaDetalleId: 'd2', cantidadNueva: 0 }],
      claveIdempotencia: expect.any(String),
    })
  })

  it('"Restaurar" deja la línea como estaba y el botón vuelve a "Autorizar"', async () => {
    pintar()
    const hoja = await abrirHoja()
    await userEvent.press(hoja.getByRole('button', { name: 'Quitar Difusor Bamboo' }))
    expect(hoja.getByRole('button', { name: 'Autorizar con cambios' })).toBeTruthy()
    await userEvent.press(hoja.getByRole('button', { name: 'Restaurar Difusor Bamboo' }))
    expect(hoja.getByRole('button', { name: 'Autorizar' })).toBeTruthy()
    expect(hoja.queryByText('quitado')).toBeNull()
  })

  it('el total del detalle se estima con lo que se ajustó en la hoja', async () => {
    pintar()
    const hoja = await abrirHoja()
    await userEvent.press(hoja.getByRole('button', { name: 'Quitar Difusor Bamboo' }))
    expect(screen.getAllByLabelText(/^Total estimado: /).length).toBeGreaterThan(0)
  })
})
