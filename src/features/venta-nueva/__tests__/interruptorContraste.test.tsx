import React from 'react'
import { Switch } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { contraste } from '@/core/ui/fw/__testing__/contraste'
import { ConFactura } from '@/features/venta-nueva/components/ConFactura'
import { VentaDirecta } from '@/features/venta-nueva/components/VentaDirecta'

let mockModo: 'light' | 'dark' = 'light'
jest.mock('@/core/utils/useNetworkStatus', () => ({ useNetworkStatus: () => ({ isConnected: true }) }))
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockModo }))

describe.each(['light', 'dark'] as const)('dirección C (%s)', (modo) => {
  beforeEach(() => { mockModo = modo })
  it.each([
    ['Con factura', <ConFactura key="f" conFactura={false} onChange={jest.fn()} lineas={[]} />],
    ['Venta directa', <VentaDirecta key="d" activa={false} onChange={jest.fn()} />],
  ])('el interruptor apagado "%s" se distingue de su riel (3:1)', (_n, ui) => {
    render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)
    const sw = screen.UNSAFE_getByType(Switch)
    expect(contraste(sw.props.thumbColor, sw.props.trackColor.false)).toBeGreaterThanOrEqual(3)
    // iOS pinta la pista apagada con `ios_backgroundColor`, no con `trackColor.false`.
    expect(sw.props.ios_backgroundColor).toBe(sw.props.trackColor.false)
  })
})
