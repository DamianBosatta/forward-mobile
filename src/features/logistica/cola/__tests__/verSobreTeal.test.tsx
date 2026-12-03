import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { themeColors, useThemeStore } from '@/libs/theme'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { ColaConsola } from '../PildoraColaConsola'
import type { AccionEnCola } from '../colaConsola'

/**
 * MV-10 (audit 10): the console card is teal, so its "Ver" link takes the same ink as the rest of the card text
 * (brandInk on teal was 1.84:1) and is underlined so it still reads as a link. The ink/teal pair itself is pinned in
 * libs/__tests__/theme-contraste.test.ts ("ink sobre teal", both themes).
 */
const accion = {
  tipo: 'entrega', clave: 'k-1', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Almacén Don Pepe',
  cuerpo: {}, cobrado: 0, conDevolucion: false, estado: { tipo: 'esperando' }, creadaEn: 1000,
} as unknown as AccionEnCola

describe.each(['light', 'dark'] as const)('"Ver" de la cola sobre la tarjeta teal (%s)', (modo) => {
  beforeEach(() => {
    useThemeStore.setState({ mode: modo })
    useAuthStore.setState({ user: { id: 'u1' } } as never)
  })

  it('usa la tinta de la tarjeta (no brandInk) y va subrayado', () => {
    render(<ColaConsola acciones={[accion]} />)
    const estilo = StyleSheet.flatten(screen.getByText('Ver').props.style)
    expect(estilo.color).toBe(themeColors[modo].ink)
    expect(estilo.color).not.toBe(themeColors[modo].brandInk)
    expect(estilo.textDecorationLine).toBe('underline')
  })
})
