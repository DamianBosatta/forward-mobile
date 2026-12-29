import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { GROSOR_CONTORNO, marcaDeContorno, radii, space, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '../__testing__/tema'
import { DocumentCard } from '../DocumentCard'

describe.each(TEMAS)('DocumentCard, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  const card = (plano: boolean, seleccionado: boolean) => {
    const { unmount } = render(
      <DocumentCard plano={plano} seleccionado={seleccionado} numero="A1" vendedor="Ana Paz" direccion="Alem 1" hora="10:00" importe={10} chip={null} onPress={jest.fn()} />,
    )
    const e = estilo(screen.getByRole('button'))
    unmount()
    return e
  }

  it.each([false, true])('is a flat card with a thick outline only when chosen (plano %s)', (plano) => {
    for (const elegida of [false, true]) {
      expect(card(plano, elegida)).toMatchObject({
        ...marcaDeContorno(c, elegida, c.surface),
        borderRadius: radii.tarjetaPlana,
        padding: space[4] - GROSOR_CONTORNO,
      })
    }
  })

  it('has neutral avatar initials', () => {
    render(<DocumentCard numero="A1" vendedor="Ana Paz" direccion="Alem 1" hora="10:00" importe={10} chip={null} onPress={jest.fn()} />)
    expect(estilo(screen.getByText('AP')).color).toBe(c.text)
  })
})
