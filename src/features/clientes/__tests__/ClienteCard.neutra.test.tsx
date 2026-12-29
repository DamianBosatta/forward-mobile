import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { GROSOR_CONTORNO, marcaDeContorno, radii, space, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { ClienteCard } from '../components/ClienteCard'

const CLIENTE = { id: 'c1', razonSocial: 'Almacen Rosa', direccion: 'Alem 3669', puedeVerSaldo: true, saldoAmount: 0 } as never

describe.each(TEMAS)('ClienteCard portfolio row, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it.each([false, true])('is a flat card with a thick outline only when chosen (%s)', (elegida) => {
    render(<ClienteCard cliente={CLIENTE} variante="cartera" seleccionado={elegida} onPress={jest.fn()} />)
    expect(estilo(screen.getByRole('button'))).toMatchObject({
      ...marcaDeContorno(c, elegida, c.surface),
      borderRadius: radii.tarjetaPlana,
      paddingVertical: space[3] - GROSOR_CONTORNO,
      paddingLeft: space[4] - GROSOR_CONTORNO,
      paddingRight: space[2] - GROSOR_CONTORNO,
    })
  })

  it('has a neutral avatar', () => {
    render(<ClienteCard cliente={CLIENTE} variante="cartera" onPress={jest.fn()} />)
    const iniciales = screen.getByText(/^[A-Z0-9]{1,2}$/)
    expect(estilo(iniciales).color).toBe(c.text)
    expect(estilo(iniciales.parent!.parent!).backgroundColor).toBe(c.surfaceAlt)
  })
})
