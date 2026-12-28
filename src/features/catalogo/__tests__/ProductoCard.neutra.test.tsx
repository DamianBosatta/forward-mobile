import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { GROSOR_CONTORNO, marcaDeContorno, radii, space, themeColors } from '@/libs/theme'
import { TEMAS, cajaDe, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { ProductoCard } from '../components/ProductoCard'

jest.mock('expo-image', () => ({ Image: () => null }))

const PRODUCTO = { id: 'p1', nombre: 'Shampoo', codigoPropio: 'PRO1', precioVenta: 10 } as never

describe.each(TEMAS)('ProductoCard, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it.each([false, true])('is a flat card with a thick outline only when chosen (%s)', (elegida) => {
    render(<ProductoCard producto={PRODUCTO} seleccionado={elegida} onPress={jest.fn()} />)
    expect(estilo(screen.getByRole('button'))).toMatchObject({
      ...marcaDeContorno(c, elegida, c.surface),
      borderRadius: radii.tarjetaPlana,
      padding: space[3] - GROSOR_CONTORNO,
    })
  })

  it('rounds the photo with the input radius', () => {
    render(<ProductoCard producto={PRODUCTO} onPress={jest.fn()} />)
    expect(cajaDe(screen.UNSAFE_getByProps({ strokeWidth: 1.6 }) as never).borderRadius).toBe(radii.entradaDeTexto)
  })
})
