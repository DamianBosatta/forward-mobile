import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { PasosNumerados } from '../PasosNumerados'
import { conTema, estilo, TEMAS } from '../__testing__/tema'

describe.each(TEMAS)('PasosNumerados, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('current step: 2 pt outline and text colour, no brand fill', () => {
    render(<PasosNumerados nombres={['Proveedor', 'Productos', 'Confirmar']} paso={2} />)
    const circulo = screen.getByLabelText('Paso 2 de 3: Productos').findAll((n) => estilo(n).borderRadius === 14)[0]
    expect(estilo(circulo)).toMatchObject({ borderWidth: 2, borderColor: c.text, backgroundColor: 'transparent' })
    expect(estilo(screen.getByText('2')).color).toBe(c.text)
    expect(estilo(screen.getByText('Productos')).color).toBe(c.text)
  })
})
