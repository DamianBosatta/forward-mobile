import * as Sentry from '@sentry/react-native'
import NetInfo from '@react-native-community/netinfo'
import { integracionDeRutas, iniciarMedicionDeConexion, tipoDeConexion } from '../medicionPantallas'

jest.mock('@sentry/react-native', () => ({ setTag: jest.fn(), expoRouterIntegration: jest.fn((o) => ({ name: 'ExpoRouter', o })) }))
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }))

const addEventListener = NetInfo.addEventListener as jest.Mock
const setTag = Sentry.setTag as jest.Mock

beforeEach(() => jest.clearAllMocks())

describe('tipoDeConexion (S4)', () => {
  it('separates wifi, mobile data and none', () => {
    expect(tipoDeConexion({ type: 'wifi', isConnected: true })).toBe('wifi')
    expect(tipoDeConexion({ type: 'cellular', isConnected: true })).toBe('datos')
    expect(tipoDeConexion({ type: 'none', isConnected: false })).toBe('sin-red')
    expect(tipoDeConexion({ type: 'wifi', isConnected: false })).toBe('sin-red')
    expect(tipoDeConexion({ type: 'ethernet', isConnected: true })).toBe('otra')
    expect(tipoDeConexion({ type: 'unknown', isConnected: null })).toBe('otra')
  })
})

describe('iniciarMedicionDeConexion', () => {
  it('does nothing without a DSN', () => {
    iniciarMedicionDeConexion(undefined)
    expect(addEventListener).not.toHaveBeenCalled()
  })

  it('tags the connection type, and the cellular generation when known, on every change', () => {
    iniciarMedicionDeConexion('https://dsn')
    const oyente = addEventListener.mock.calls[0][0]
    oyente({ type: 'cellular', isConnected: true, details: { cellularGeneration: '3g' } })
    expect(setTag).toHaveBeenCalledWith('conexion', 'datos')
    expect(setTag).toHaveBeenCalledWith('conexion.generacion', '3g')
    oyente({ type: 'wifi', isConnected: true, details: {} })
    expect(setTag).toHaveBeenCalledWith('conexion', 'wifi')
    expect(setTag).toHaveBeenCalledWith('conexion.generacion', 'ninguna')
  })

  it('swallows any failure of Sentry or NetInfo', () => {
    setTag.mockImplementation(() => { throw new Error('boom') })
    iniciarMedicionDeConexion('https://dsn')
    expect(() => addEventListener.mock.calls[0][0]({ type: 'wifi', isConnected: true })).not.toThrow()
    addEventListener.mockImplementationOnce(() => { throw new Error('boom') })
    expect(() => iniciarMedicionDeConexion('https://dsn')).not.toThrow()
  })
})

describe('integracionDeRutas', () => {
  it('turns on time to initial display and nothing that sends concrete params', () => {
    integracionDeRutas()
    expect(Sentry.expoRouterIntegration).toHaveBeenCalledWith({ enableTimeToInitialDisplay: true })
  })
})
