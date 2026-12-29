import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { OptionCard } from '../OptionCard'
import { conTema, estilo, TEMAS } from '../__testing__/tema'

describe.each(TEMAS)('OptionCard, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('chosen: 2 pt outline in text colour; not chosen: transparent outline; both radius 12 with the card fill', () => {
    render(<><OptionCard label="Sí" selected detail="Con detalle" onPress={jest.fn()} /><OptionCard label="No" minHeight={132} onPress={jest.fn()} /></>)
    const base = { borderWidth: 2, borderRadius: radii.contorno, backgroundColor: c.surface }
    expect(estilo(screen.getByRole('radio', { name: 'Sí' }))).toMatchObject({ ...base, borderColor: c.text, minHeight: 76 })
    expect(estilo(screen.getByRole('radio', { name: 'No' }))).toMatchObject({ ...base, borderColor: 'transparent', minHeight: 132 })
    expect(estilo(screen.getByText('Sí')).color).toBe(c.text)
    expect(estilo(screen.getByText('Con detalle')).color).toBe(c.textMuted)
  })
})
