import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { useAuthStore } from '@/features/auth/store/auth.store'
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

describe.each(TEMAS)('Inicio en tablet: "+ Nueva venta" (%s)', (tema) => {
  beforeEach(() => {
    conTema(tema)
    mockPush.mockClear()
    mockDims.mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 })
  })
  afterEach(() => conTema('light'))

  it('Mi día lleva la pastilla lime "Nueva venta" que abre la venta nueva', async () => {
    conPermisos(['MOD_VENTAS', true])
    render(<InicioRoute />)
    const boton = screen.getByRole('button', { name: 'Nueva venta' })
    expect(estilo(boton)).toMatchObject({ backgroundColor: themeColors[tema].fabBg })
    await userEvent.press(boton)
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/nueva', { dangerouslySingular: true })
  })

  it('sin permiso de crear ventas (depósito) no se dibuja', () => {
    conPermisos(['MOD_STOCK', false])
    render(<InicioRoute />)
    expect(screen.getByText('DEPOSITO')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Nueva venta' })).toBeNull()
  })

  it('en teléfono no hay pastilla: el "+" va en la barra', () => {
    mockDims.mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 })
    conPermisos(['MOD_VENTAS', true])
    render(<InicioRoute />)
    expect(screen.getAllByRole('button', { name: 'Nueva venta' })).toHaveLength(1)
    expect(screen.getByTestId('barra-centro')).toBeTruthy()
  })
})
