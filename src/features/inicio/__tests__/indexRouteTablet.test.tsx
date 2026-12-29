import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import InicioRoute from '../../../../app/(tabs)/index'

const mockPush = jest.fn()
const mockDims = jest.fn()
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('../../../../app/(tabs)/logistica/consola', () => ({ __esModule: true, default: () => require('react').createElement(require('react-native').Text, null, 'RUTA_DEL_DIA') }))
jest.mock('@/features/inicio/components/InicioScreen', () => ({ InicioScreen: () => require('react').createElement(require('react-native').Text, null, 'GESTION') }))
jest.mock('@/features/inicio/components/MiDiaScreen', () => ({ MiDiaScreen: () => require('react').createElement(require('react-native').Text, null, 'MIDIA') }))
jest.mock('@/features/inicio/components/InicioDeposito', () => ({ InicioDeposito: () => require('react').createElement(require('react-native').Text, null, 'DEPOSITO') }))

const conPermisos = (...pares: Array<[string, boolean]>) =>
  useAuthStore.setState({
    user: { id: 'u', username: 'u', roles: [], permissions: pares.map(([module, canCreate]) => ({ module, canRead: true, canCreate })) },
  } as never)

// On a tablet each Inicio screen puts "Nueva venta" in its own top bar (see inicio, miDia and inicioDeposito tests).
describe('Inicio route: it draws no floating "Nueva venta"', () => {
  it('on a tablet', () => {
    mockDims.mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 })
    conPermisos(['MOD_VENTAS', true])
    render(<InicioRoute />)
    expect(screen.getByText('MIDIA')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Nueva venta' })).toBeNull()
  })

  it('on a phone the only "+" is the one in the bottom bar', () => {
    mockDims.mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 })
    conPermisos(['MOD_VENTAS', true])
    render(<InicioRoute />)
    expect(screen.getAllByRole('button', { name: 'Nueva venta' })).toHaveLength(1)
    expect(screen.getByTestId('barra-centro')).toBeTruthy()
  })
})
