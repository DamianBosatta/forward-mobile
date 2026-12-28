import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { DepositoCompra } from '../RecepcionCompra'

const DEPOSITOS = [{ id: 'a', nombre: 'Central' }, { id: 'b', nombre: 'Sur' }]

describe.each(TEMAS)('DepositoCompra, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('chosen depot: 2 pt outline in text colour, radius 12, card fill kept', () => {
    render(<DepositoCompra depositos={DEPOSITOS} depositoId="a" onDeposito={jest.fn()} puedeElegir />)
    const base = { borderWidth: 2, borderRadius: radii.contorno, backgroundColor: c.surface, minHeight: 56 }
    expect(estilo(screen.getByRole('radio', { name: 'Central' }))).toMatchObject({ ...base, borderColor: c.text, paddingHorizontal: 14 })
    expect(estilo(screen.getByRole('radio', { name: 'Sur' }))).toMatchObject({ ...base, borderColor: 'transparent' })
    expect(estilo(screen.getByText('Central')).color).toBe(c.text)
  })
})
