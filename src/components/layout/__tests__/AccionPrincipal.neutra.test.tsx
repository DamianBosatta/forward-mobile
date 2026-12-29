/** The icon of each section's main action, on the phone circle and on the tablet pill. */
import React from 'react'
import { Text } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { ArrowLeftRight, PackagePlus, Plus, ShoppingCart, UserPlus } from 'lucide-react-native'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { ConAccesosRapidos } from '../AccesosRapidos'
import { useAccionEnBarra } from '../AccionPrincipalFab'
import type { SeccionPrincipal } from '../accionPrincipal'

const mockDims = jest.fn()

jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({ useNavigation: () => ({ dispatch: jest.fn() }), DrawerActions: { openDrawer: () => ({}) } }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn() } }))
jest.mock('@/core/auth/RequirePermission', () => ({ usePermissions: () => ({ canDo: () => true, hasCapability: () => false }) }))
jest.mock('@/features/cuentas/lib/permiso', () => ({ usePuedeTransferir: () => true }))

const conAncho = (width: number) => mockDims.mockReturnValue({ width, height: 800, scale: 2, fontScale: 1 })

function EnBarra({ seccion }: { seccion: SeccionPrincipal }) {
  return <>{useAccionEnBarra(seccion)}</>
}

const CASOS = [
  ['inicio', 'Nueva venta', ShoppingCart],
  ['ventas', 'Nueva venta', ShoppingCart],
  ['compras', 'Nueva compra', PackagePlus],
  ['clientes', 'Nuevo cliente', UserPlus],
  ['cobros', 'Nueva transferencia', ArrowLeftRight],
] as const

afterEach(() => conTema('light'))

describe.each(TEMAS)('ícono de la acción principal (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it.each(CASOS)('teléfono, %s: el círculo "%s" lleva su ícono y no el "+"', (seccion, label, Icono) => {
    conAncho(390)
    render(
      <ConAccesosRapidos activa={seccion}>
        <Text>Contenido</Text>
      </ConAccesosRapidos>,
    )
    expect(screen.getByRole('button', { name: label })).toBeTruthy()
    expect(screen.UNSAFE_getAllByType(Icono)).toHaveLength(1)
    expect(screen.UNSAFE_queryByType(Plus)).toBeNull()
  })

  it.each(CASOS)('tablet, %s: la pastilla "%s" lleva el mismo ícono', (seccion, label, Icono) => {
    conAncho(1024)
    render(<EnBarra seccion={seccion} />)
    expect(screen.getByRole('button', { name: label })).toBeTruthy()
    expect(screen.UNSAFE_getByType(Icono)).toBeTruthy()
    expect(screen.UNSAFE_queryByType(Plus)).toBeNull()
  })
})
