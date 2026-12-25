/**
 * Tablet, tema claro: los íconos del sistema van claros porque el menú fijo es oscuro (MB-19, app/_layout). El resto
 * de la pantalla es claro, así que la barra pinta de oscuro la franja de atrás de la hora y la batería.
 */
import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { TopBar } from '../index'

const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
let mockOscuro = false
jest.mock('@/libs/theme', () => ({ ...jest.requireActual('@/libs/theme'), useIsDark: () => mockOscuro }))
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context'))
const { SafeAreaInsetsContext } = jest.requireActual('react-native-safe-area-context')

const pintar = (width: number) => {
  mockDims.mockReturnValue({ width, height: 1194, scale: 2, fontScale: 1 })
  render(
    <SafeAreaInsetsContext.Provider value={{ top: 30, bottom: 10, left: 0, right: 0 }}>
      <TopBar title="Stock" />
    </SafeAreaInsetsContext.Provider>,
  )
  return screen.queryByTestId('franja-barra-de-estado')
}

describe('TopBar: franja detrás de la barra de estado', () => {
  beforeEach(() => { mockOscuro = false })

  it('tablet en claro: franja oscura del alto de la barra del sistema', () => {
    expect(StyleSheet.flatten(pintar(834)?.props.style)).toMatchObject({ height: 30, backgroundColor: themeColors.light.panelOscuro })
  })

  it('tablet en oscuro: sin franja, el fondo ya es oscuro', () => {
    mockOscuro = true
    expect(pintar(834)).toBeNull()
  })

  it('teléfono en claro: sin franja, los íconos son oscuros', () => {
    expect(pintar(390)).toBeNull()
  })
})
