import React from 'react'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useThemeStore } from '@/libs/theme'
import { reintentarConexionAhora } from '@/core/utils/useNetworkStatus'
import { AvisoSinConexionContext, TopBar } from '../TopBar'

/**
 * MR-07 (audit 10): next to the no-connection notice there is a "Reintentar ahora" button. Rule
 * (plan-mejoras-auditoria-10, MR-07): "agregar un botón 'Reintentar ahora' junto al aviso de sin conexión que llame a
 * `reintentarConexionAhora()`". It only shows while the app is offline.
 */
jest.mock('@/core/utils/useNetworkStatus', () => ({ reintentarConexionAhora: jest.fn() }))
jest.mock('expo-router', () => ({ usePathname: () => '/ventas' }))
const mockReintentar = reintentarConexionAhora as jest.Mock

const pintar = (sinConexion: boolean) =>
  render(
    <AvisoSinConexionContext.Provider value={sinConexion}>
      <TopBar title="Ventas" leading={{ kind: 'menu', onPress: jest.fn() }} />
    </AvisoSinConexionContext.Provider>,
  )

beforeEach(() => { mockReintentar.mockReset() })

describe.each(['light', 'dark'] as const)('TopBar: Reintentar ahora (tema %s)', (modo) => {
  beforeEach(() => { useThemeStore.setState({ mode: modo }) })

  it('sin conexión, el botón está junto al aviso y al tocarlo pregunta a la API en el acto', async () => {
    let responder: (v: boolean) => void = () => undefined
    mockReintentar.mockReturnValue(new Promise<boolean>((r) => { responder = r }))
    pintar(true)
    expect(screen.getByText('Sin conexión - Modo lectura (Cache)')).toBeTruthy()

    await userEvent.press(screen.getByRole('button', { name: 'Reintentar ahora' }))

    expect(mockReintentar).toHaveBeenCalledTimes(1)
    await act(async () => { responder(false) })
    expect(screen.getByRole('button', { name: 'Reintentar ahora' })).toBeTruthy()
  })

  it('con conexión no hay botón', () => {
    pintar(false)
    expect(screen.queryByRole('button', { name: 'Reintentar ahora' })).toBeNull()
    expect(screen.queryByText('Sin conexión - Modo lectura (Cache)')).toBeNull()
  })
})
