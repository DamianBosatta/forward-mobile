import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { storage } from '@/core/utils/storage'
import { VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 800, scale: 2, fontScale: 1 }) }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: {
    get: () => Promise.resolve(undefined),
    post: () => Promise.resolve({ ventaId: 'b1', version: 7, message: 'Borrador creado.' }),
    put: () => Promise.resolve({ ventaId: 'b1', version: 8, message: 'ok' }),
  },
}))
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
  Redirect: () => null,
}))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false },
}))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
const mockBoton = (label: string, onPress: () => void) => {
  const { Pressable: P, Text: T } = require('react-native')
  return <P accessibilityRole="button" onPress={onPress}><T>{label}</T></P>
}
jest.mock('../components/ElegirClienteVenta', () => ({
  ElegirClienteVenta: ({ onElegir }: { onElegir: (c: object) => void }) =>
    mockBoton('Elegir Tarantino', () => onElegir({ id: 'c1', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })),
}))
jest.mock('../components/CatalogoVenta', () => ({
  CatalogoVenta: ({ onVerVenta }: { onVerVenta: () => void }) => mockBoton('Ver venta', onVerVenta),
}))

describe.each(TEMAS)('VentaNuevaPantalla, carrito: estética neutra (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(async () => {
    storage.clearAll()
    useCarritoVenta.setState({ lineas: [] })
    conTema(tema)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    render(<QueryClientProvider client={qc}><VentaNuevaPantalla /></QueryClientProvider>)
    await userEvent.press(screen.getByRole('button', { name: 'Elegir Tarantino' }))
    await userEvent.press(screen.getByRole('button', { name: /^Continuar a productos/ }))
    await userEvent.press(screen.getByRole('button', { name: 'Ver venta' }))
  })

  it('"Agregar productos" es el botón secundario de la app: relleno gris, sin contorno', () => {
    const s = estilo(screen.getByRole('button', { name: 'Agregar productos' }))
    expect(s).toMatchObject({ minHeight: 56, borderRadius: radii.botonRecto, backgroundColor: c.surfaceAlt })
    expect(s.borderWidth).toBeUndefined()
  })

  it('la fila de ajuste es una tarjeta plana', () => {
    const s = estilo(screen.getByRole('button', { name: 'Descuento a toda la venta' }))
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: c.surface })
    expect(s.borderWidth).toBeUndefined()
  })
})
