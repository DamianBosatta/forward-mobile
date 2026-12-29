import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { CircleCheck } from 'lucide-react-native'
import { themeColors, useThemeStore } from '@/libs/theme'
import { AvisadoVentas } from '../AvisadoVentas'

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('../PasoSiguiente', () => ({ PasoSiguiente: () => null, TEXTO_ULTIMA_PARADA: '' }))
jest.mock('../../hooks/useEntregaGuardada', () => ({ useEntregaGuardada: () => null }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { notification: jest.fn() } }))

describe.each(['light', 'dark'] as const)('AvisadoVentas, estética neutra (%s)', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))
  afterAll(() => useThemeStore.setState({ mode: 'system' }))

  it('el tilde de hecho va en el verde de lo hecho', () => {
    render(<AvisadoVentas siguiente={null} onSiguiente={jest.fn()} onCerrar={jest.fn()} onTermine={jest.fn()} />)
    expect(screen.UNSAFE_getByType(CircleCheck).props.color).toBe(themeColors[modo].hechoIcon)
  })
})
