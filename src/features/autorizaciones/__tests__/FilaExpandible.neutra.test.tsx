import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { FilaExpandible } from '../components/FilaExpandible'

describe.each(TEMAS)('FilaExpandible, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('keeps the dashed line with the card radius', () => {
    render(<FilaExpandible testID="fila" rotulo="4 sin problema" abierto={false} onToggle={jest.fn()} accessibilityLabel="Ver" />)
    expect(estilo(screen.getByTestId('fila'))).toMatchObject({ borderRadius: radii.tarjetaPlana, borderStyle: 'dashed', borderColor: themeColors[tema].borderStrong })
  })
})
