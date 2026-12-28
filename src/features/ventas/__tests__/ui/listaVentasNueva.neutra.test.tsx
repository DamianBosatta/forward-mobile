import React from 'react'
import { Text } from 'react-native'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { GROSOR_CONTORNO, radii, themeColors, typeScale } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { ListaVentasNueva } from '../../components/ListaVentasNueva'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({ api: { get: (...a: unknown[]) => mockGet(...a) }, API_URL: 'x' }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }) }))
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))

const venta = (o: Record<string, unknown>) => ({
  id: 'v1', codigoPedido: 'A00418', vendedorNombre: 'Emanuel Parraquini', direccionCliente: 'Juan B. Justo 6376',
  nombreFantasiaCliente: 'Carlos', razonSocialCliente: 'Carlos SRL', fecha: new Date().toISOString(), estado: 'Confirmada',
  totalAmount: 214560, tipoOperacion: 2, ...o,
})
const items = [venta({}), venta({ id: 'v2', codigoPedido: 'A00415', direccionCliente: 'Brandsen 3314', estado: 'Entregada' })]

function pantalla(ancho: number, alto = 800) {
  mockDims.mockReturnValue({ width: ancho, height: alto, scale: 2, fontScale: 1 })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ListaVentasNueva detalle={(id) => <Text>{`detalle ${id}`}</Text>} />
    </QueryClientProvider>,
  )
}
const fila = (numero: string) => screen.getByRole('button', { name: new RegExp(numero) })

beforeEach(() => {
  mockGet.mockReset().mockImplementation((url: string) => {
    if (url.includes('borradores/mios')) return Promise.resolve([])
    if (url.includes('/resumen')) return Promise.resolve({ totalVendido: 949340, cantidad: 2, porAutorizar: 0 })
    return Promise.resolve({ items, page: 1, pageSize: 20, totalCount: 2, totalPages: 1, hasNextPage: false })
  })
})

describe.each(TEMAS)('sales list, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('shows the total as a large figure on a flat card', async () => {
    pantalla(390)
    const tarjeta = await screen.findByTestId('totales-lista')
    expect(estilo(tarjeta)).toMatchObject({ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana })
    expect(estilo(tarjeta).borderWidth).toBeUndefined()
    expect(estilo(within(tarjeta).getByText(/^\$/)).fontSize).toBe(typeScale.numeroProtagonista.fontSize)
  })

  it('marks only the delivered sale with the green circle', async () => {
    pantalla(360)
    await screen.findByText('Mostrando 2 de 2')
    expect(within(fila('A00415')).getByTestId('chip-marca-hecho', { includeHiddenElements: true })).toBeTruthy()
    expect(within(fila('A00418')).queryByTestId('chip-marca-hecho', { includeHiddenElements: true })).toBeNull()
  })

  it('on a landscape tablet outlines the chosen row, moves it and clears it with the tab', async () => {
    pantalla(1280, 800)
    await screen.findByText('Mostrando 2 de 2')
    const contorno = (n: string) => estilo(fila(n)).borderColor
    expect(estilo(fila('A00418')).borderWidth).toBe(GROSOR_CONTORNO)
    expect(contorno('A00418')).toBe('transparent')

    await userEvent.press(fila('A00418'))
    expect(screen.getByText('detalle v1')).toBeTruthy()
    expect(contorno('A00418')).toBe(c.text)
    expect(fila('A00418')).toBeSelected()
    expect(contorno('A00415')).toBe('transparent')

    await userEvent.press(fila('A00415'))
    expect(contorno('A00415')).toBe(c.text)
    expect(contorno('A00418')).toBe('transparent')

    await userEvent.press(screen.getByRole('radio', { name: 'Presupuestos' }))
    await screen.findByText('Mostrando 2 de 2')
    expect(screen.queryByText('detalle v2')).toBeNull()
    expect(contorno('A00415')).toBe('transparent')
  })

  it('on a phone no row carries a selection state', async () => {
    pantalla(390)
    await screen.findByText('Mostrando 2 de 2')
    expect(fila('A00418').props.accessibilityState?.selected).toBeUndefined()
  })
})
