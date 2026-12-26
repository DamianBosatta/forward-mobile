/**
 * Barra de estado (S6): los íconos del sistema (app/_layout) y lo que la barra superior pinta detrás de ellos se
 * tienen que contrastar, en tablet y en teléfono. Ninguno de los dos lados va escrito a mano en el test.
 */
import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { TopBar } from '../index'
import { TEMAS, conTema } from '../__testing__/tema'
import { contraste } from '../__testing__/contraste'

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }))
jest.mock('expo-local-authentication', () => ({}))
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context'))
const { SafeAreaInsetsContext } = jest.requireActual('react-native-safe-area-context')
jest.setTimeout(60_000)

const ALTO = 30

/** El último fondo pintado en la franja de arriba: el de la barra, o el de algo puesto encima de ella. */
const fondoDeLaFranja = () => {
  const estilos = screen.UNSAFE_root.findAll((n) => (n.type as unknown) === 'View').map((n) => StyleSheet.flatten(n.props.style) ?? {})
  const barra = estilos.find((e) => e.paddingTop === ALTO && e.backgroundColor)
  const encima = estilos.filter((e) => e.position === 'absolute' && e.top === 0 && e.backgroundColor)
  return String((encima[encima.length - 1] ?? barra)?.backgroundColor)
}

const iconos = (oscuro: boolean) =>
  (require('../../../../../app/_layout').estiloDeBarraDeEstado as (isDark: boolean) => string)(oscuro) === 'dark' ? '#000000' : '#FFFFFF'

afterEach(() => conTema('light'))

describe.each(TEMAS)('TopBar detrás de la barra de estado, tema %s', (tema) => {
  beforeEach(() => conTema(tema))

  it.each([['tablet', 834], ['teléfono', 390]] as const)('%s: los íconos del sistema se leen sobre el fondo pintado', (_nombre, width) => {
    mockDims.mockReturnValue({ width, height: 1194, scale: 2, fontScale: 1 })
    render(
      <SafeAreaInsetsContext.Provider value={{ top: ALTO, bottom: 10, left: 0, right: 0 }}>
        <TopBar title="Stock" />
      </SafeAreaInsetsContext.Provider>,
    )
    expect(contraste(iconos(tema === 'dark'), fondoDeLaFranja())).toBeGreaterThanOrEqual(4.5)
  })
})
