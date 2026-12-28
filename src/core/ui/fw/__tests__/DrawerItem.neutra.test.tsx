// Neutral look: the current screen in the side menu is a soft fill with no border, text and icon in the text colour.
import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { Home } from 'lucide-react-native'
import { radii, themeColors } from '@/libs/theme'
import { DrawerItem } from '../DrawerItem'
import { TEMAS, conTema, estilo } from '../__testing__/tema'

describe.each(TEMAS)('DrawerItem, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))
  const caja = () => estilo(screen.getByRole('button'))
  const colorDe = (texto: string) => StyleSheet.flatten(screen.getByText(texto).props.style).color

  it.each([false, true])('the current screen: soft fill, no border, text colour (tablet=%s)', (oscuro) => {
    render(<DrawerItem label="Ventas" hint="Solo ver" activa oscuro={oscuro} onPress={jest.fn()} />)
    expect(caja()).toMatchObject({ backgroundColor: c.surfaceAlt, borderWidth: 0 })
    expect(colorDe('Ventas')).toBe(c.text)
    expect(colorDe('Solo ver')).toBe(c.text)
  })

  it('the icon of the current screen uses the text colour', () => {
    render(<DrawerItem label="Inicio" icon={Home} activa onPress={jest.fn()} />)
    expect(screen.UNSAFE_getByType(Home).props.color).toBe(c.text)
  })

  it.each([false, true])('the mock-up shape: radius 8, 48 high, nothing subtracted from the padding (chosen=%s)', (activa) => {
    render(<DrawerItem label="Ventas" activa={activa} onPress={jest.fn()} />)
    expect(caja()).toMatchObject({ borderRadius: radii.itemDeMenu, minHeight: 48, paddingHorizontal: 12, borderWidth: 0 })
  })

  it('an unchosen row keeps its own background, muted hint and text colour', () => {
    render(<DrawerItem label="Pagos" hint="Solo ver" fondo={c.surface} onPress={jest.fn()} />)
    expect(caja().backgroundColor).toBe(c.surface)
    expect(colorDe('Pagos')).toBe(c.text)
    expect(colorDe('Solo ver')).toBe(c.textMuted)
  })
})
