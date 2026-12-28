import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { DetalleVenta } from '../../components/DetalleVenta'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'https://api',
  api: { get: (...a: unknown[]) => mockGet(...a) },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }))
jest.setTimeout(20000)

// Estado numérico del servidor: 3 = confirmado; 'Entregada' por nombre.
function pantalla(estado: number | string) {
  const venta = {
    id: 'v9', codigoPedido: 'A00419', clienteId: 'c7', clienteNombre: 'Abel SRL', vendedorId: 'u1', vendedorNombre: 'Lucía',
    estado, tipoOperacion: 2, version: 3, fecha: new Date().toISOString(), totalAmount: 100, subtotalBrutoAmount: 100,
    porcentajeDescuento: 0, montoDescuentoAmount: 0, cargoFleteAmount: 0, conFactura: false,
  }
  const imputacion = { numeroPago: 'P-1', medioPago: 'Efectivo', cuentaNombre: null, monto: 40, fechaImputacion: '2026-10-30T15:00:00Z', origen: 'AutomaticaFifo' }
  mockGet.mockReset().mockImplementation((url: string) => {
    if (url === '/api/v1/Ventas/v9') return Promise.resolve({ venta, detalles: [], bultos: [] })
    if (url === '/api/v1/Ventas/v9/pagos') return Promise.resolve({ ventaId: 'v9', total: 100, montoPagado: 40, saldoPendiente: 60, estadoPago: 'Parcial', imputaciones: [imputacion] })
    return Promise.resolve(undefined)
  })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><DetalleVenta id="v9" /></QueryClientProvider>)
}

beforeEach(() => {
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [] } as never })
})

/** El primer ancestro con radio: la tarjeta que envuelve a un texto. */
function tarjetaDe(texto: string) {
  let n = screen.getByText(texto).parent
  while (n && estilo(n).borderRadius === undefined) n = n.parent
  return estilo(n!)
}

describe.each(TEMAS)('sale detail, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('has flat cards with the plain card radius', async () => {
    pantalla('Confirmada')
    const cobro = await screen.findByTestId('detalle-cobro')
    const tarjetas = [estilo(cobro), tarjetaDe('Condición de pago'), tarjetaDe('Preparando')]
    for (const t of tarjetas) {
      expect(t).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: c.surface })
      expect(t.borderWidth).toBeUndefined()
    }
  })

  it('draws the order progress in the "done" green', async () => {
    pantalla('Confirmada')
    const tramo = await screen.findByTestId('tramo-Confirmado')
    const [relleno] = tramo.children
    expect(typeof relleno).not.toBe('string')
    expect(estilo(relleno as never).backgroundColor).toBe(c.hechoIcon)
  })

  it.each([['Entregada', true], ['Confirmada', false]] as const)('%s: green circle on the state chip = %s', async (estado, marcada) => {
    pantalla(estado)
    await screen.findByText('Condición de pago')
    expect(screen.queryByTestId('chip-marca-hecho', { includeHiddenElements: true }) !== null).toBe(marcada)
  })
})
