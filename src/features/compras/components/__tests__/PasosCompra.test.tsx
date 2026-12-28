import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { PasosCompra } from '../PasosCompra'

describe.each(TEMAS)('PasosCompra, tema %s (S4, S8)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]
  const circulo = (nombre: string) => screen.getByLabelText(nombre).findAll((n) => estilo(n).borderRadius === 14)[0]

  it('tarjeta plana; hecho en verde de "bien" con tilde, actual con contorno de elegido, pendiente con contorno', () => {
    render(<PasosCompra paso={2} />)
    expect(estilo(screen.getByTestId('tarjeta-de-avance'))).toMatchObject({ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana })
    expect(estilo(screen.getByTestId('tarjeta-de-avance')).borderWidth).toBeUndefined()
    expect(estilo(screen.getByText('Paso 2 de 4')).color).toBe(c.text)
    expect(estilo(circulo('Paso 1 de 4: Proveedor')).backgroundColor).toBe(c.success)
    expect(screen.getByLabelText('Paso 1 de 4: Proveedor').findAll((n) => n.props.color === c.onState).length).toBeGreaterThan(0)
    expect(estilo(circulo('Paso 2 de 4: Productos'))).toMatchObject({ backgroundColor: 'transparent', borderColor: c.text, borderWidth: 2 })
    expect(estilo(screen.getByText('2')).color).toBe(c.text)
    expect(estilo(screen.getByText('Productos')).color).toBe(c.text)
    expect(estilo(circulo('Paso 3 de 4: Carrito'))).toMatchObject({ backgroundColor: 'transparent', borderWidth: 2 })
  })
})
