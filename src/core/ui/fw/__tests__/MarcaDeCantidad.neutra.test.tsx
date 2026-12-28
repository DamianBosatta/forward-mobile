import React from 'react'
import { Text } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { Plus } from 'lucide-react-native'
import { radii, themeColors } from '@/libs/theme'
import { MarcaDeCantidad } from '../MarcaDeCantidad'
import { TEMAS, conTema, estilo } from '../__testing__/tema'
import { contraste } from '../__testing__/contraste'

afterEach(() => conTema('light'))

const marca = () => screen.getByTestId('marca', { includeHiddenElements: true })

describe.each(TEMAS)('MarcaDeCantidad, estética neutra (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('la cantidad cargada va rellena en el verde de los botones, con su letra legible encima', () => {
    render(
      <MarcaDeCantidad testID="marca" cargada>
        <Text style={{ color: c.brandInk }}>3 u</Text>
      </MarcaDeCantidad>,
    )
    expect(estilo(marca())).toMatchObject({ backgroundColor: c.primaryBg, height: 48, minWidth: 48, borderRadius: radii.pastilla })
    expect(estilo(marca()).borderWidth).toBeUndefined()
    const tinta = estilo(screen.getByText('3 u')).color as string
    expect(tinta).toBe(c.primaryFg)
    expect(contraste(tinta, c.primaryBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('sin cantidad es un círculo neutro sin contorno, con el "+" en el color del texto', () => {
    render(
      <MarcaDeCantidad testID="marca">
        <Plus size={20} color={c.brandInk} />
      </MarcaDeCantidad>,
    )
    expect(estilo(marca())).toMatchObject({ backgroundColor: c.surfaceAlt, height: 48, width: 48, borderRadius: radii.pastilla })
    expect(estilo(marca()).borderWidth).toBeUndefined()
    expect(marca().findAll((n) => n.props.color === c.brandInk)).toHaveLength(0)
    expect(marca().findAll((n) => n.props.color === c.text).length).toBeGreaterThan(0)
  })
})
