import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { Check } from 'lucide-react-native'
import { radii, themeColors } from '@/libs/theme'
import { StatusChip } from '../StatusChip'
import { TEMAS, conTema, estilo } from '../__testing__/tema'

afterEach(() => conTema('light'))

const chip = () => screen.getByLabelText('Estado: Entregado')

describe.each(TEMAS)('StatusChip, estética neutra (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('el chip "entregado" sigue como hoy: sin marca y con sus colores', () => {
    render(<StatusChip estado="entregado" />)
    expect(estilo(chip())).toMatchObject({ backgroundColor: c.chip.entregado.bg, borderRadius: radii.estado, minHeight: 24 })
    expect(estilo(screen.getByText('Entregado')).color).toBe(c.chip.entregado.text)
    expect(screen.UNSAFE_queryAllByType(Check)).toHaveLength(0)
  })

  it.each([false, true])('la etiqueta va en un solo renglón: Android no parte "Hay stock" (hecho: %s)', (hecho) => {
    render(<StatusChip estado="entregado" label="Hay stock" hecho={hecho} />)
    expect(screen.getByText('Hay stock').props.numberOfLines).toBe(1)
  })

  it('con `hecho` es una etiqueta neutra con el círculo verde y la tilde negra, y se lee igual', () => {
    render(<StatusChip estado="entregado" hecho />)
    expect(estilo(chip()).backgroundColor).toBe(c.surfaceAlt)
    expect(estilo(screen.getByText('Entregado')).color).toBe(c.text)
    expect(estilo(screen.getByTestId('chip-marca-hecho', { includeHiddenElements: true }))).toMatchObject({ width: 16, height: 16, backgroundColor: c.hechoFill, borderRadius: radii.pastilla })
    expect(screen.UNSAFE_getByType(Check).props.color).toBe(c.onHecho)
  })
})
