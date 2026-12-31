import React from 'react'
import { StyleSheet } from 'react-native'
import { space } from '@/libs/theme'
import { screen } from '@testing-library/react-native'
import { CuentaCorrienteCliente } from '../components/CuentaCorrienteCliente'
import { api } from '@/core/api/client'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { estadoDeCuenta, fichaConCuentas, noEncontrado, paginaDeMovimientos } from '../__testing__/servidor'

// On a tablet the account buttons keep the form column instead of stretching; the phone layout does not change.

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: mockAncho(), isTablet: mockAncho() >= 600, isTabletLandscape: mockAncho() >= 900, isLarge: mockAncho() >= 600 }) }))

const get = api.get as jest.Mock
jest.setTimeout(15_000)

beforeEach(() => {
  jest.clearAllMocks()
  conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true, canCreate: true }])
  get.mockImplementation(async (url: string) => {
    if (url.endsWith('/estado-cuenta')) return estadoDeCuenta()
    if (url.includes('/socios/c1/movimientos')) throw noEncontrado()
    if (url.includes('/movimientos')) return paginaDeMovimientos([])
    return fichaConCuentas()
  })
})
afterEach(() => conTema('light'))

/** Flattened style of the tablet column that holds the button. */
function columnaDe(nombre: string) {
  let nodo = screen.getByRole('button', { name: nombre }).parent
  while (nodo && !(nodo.props.testID === 'form-container' && typeof nodo.type === 'string')) nodo = nodo.parent
  return StyleSheet.flatten(nodo?.props.style)
}

describe.each(TEMAS)('ancho de los botones de la cuenta (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it.each([
    ['teléfono', 390, { width: '100%', gap: space[2] }, { width: '100%', alignSelf: 'flex-start' }],
    ['tablet vertical (pie)', 768, { width: '100%', maxWidth: 640, alignSelf: 'center', gap: space[2] }, { width: '100%', maxWidth: 640, alignSelf: 'flex-start' }],
    // Landscape puts "Cobrar" on top, lined up to the left with the movements table.
    ['tablet horizontal (arriba)', 1194, { width: '100%', maxWidth: 640, alignSelf: 'flex-start' }, { width: '100%', maxWidth: 640, alignSelf: 'flex-start' }],
  ])('%s', async (_n, ancho, cobrar, exportar) => {
    mockAncho.mockReturnValue(ancho)
    renderConQuery(<CuentaCorrienteCliente socioId="c1" />)
    await screen.findByRole('button', { name: 'Estado de cuenta' }, { timeout: 5000 })

    expect(columnaDe('Cobrar')).toEqual(cobrar)
    expect(columnaDe('Estado de cuenta')).toEqual(exportar)
  })
})
