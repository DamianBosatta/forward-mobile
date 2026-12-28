import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, space, themeColors } from '@/libs/theme'
import { cajaDe, conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { CatalogoVenta } from '../components/CatalogoVenta'
import { useCarritoVenta } from '../hooks/useCarritoVenta'

const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
const conPantalla = (width: number, height: number) => mockDims.mockReturnValue({ width, height, scale: 2, fontScale: 1 })
jest.mock('../hooks/useCatalogoVenta', () => ({
  useCatalogoVenta: () => ({ productos: [require('../__testing__/producto').producto()], isLoading: false }),
}))

describe.each(TEMAS)('CatalogoVenta: estética neutra (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => {
    conTema(tema)
    useCarritoVenta.setState({ lineas: [] })
    conPantalla(360, 800)
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
  })

  it('el buscador es la pastilla gris de todos los buscadores, sin borde, y sigue midiendo 48', () => {
    const caja = cajaDe(screen.getByLabelText('Producto, marca o código'))
    expect(caja).toMatchObject({ height: 48, borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt })
    expect(caja.borderWidth).toBeUndefined()
  })

  // El pie apilado es más alto: el encabezado y el pie se ajustan como en la maqueta para que la lista no pierda filas.
  it('el encabezado y el pie van apretados, como en la maqueta', () => {
    expect(estilo(screen.getByTestId('catalogo-encabezado'))).toMatchObject({ paddingTop: 0, paddingBottom: space[1], gap: space[2] })
    expect(estilo(screen.getByTestId('catalogo-conteo'))).toMatchObject({ marginTop: -space[1] })
    expect(estilo(screen.getByTestId('carrito-barra-contenido'))).toMatchObject({ paddingTop: space[2], gap: space[2] })
  })
})

describe.each(TEMAS)('CatalogoVenta en tablet: estética neutra (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => {
    conTema(tema)
    useCarritoVenta.setState({ lineas: [] })
  })

  it('horizontal: el buscador es la misma pastilla y el panel muestra el total arriba de "Ver carrito"', () => {
    conPantalla(1194, 834)
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
    expect(cajaDe(screen.getByLabelText('Producto, marca o código'))).toMatchObject({ borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt })
    const arbol = JSON.stringify(screen.toJSON())
    expect(screen.getByTestId('carrito-panel')).toBeTruthy()
    expect(arbol.indexOf('carrito-total')).toBeLessThan(arbol.lastIndexOf('Ver carrito'))
  })

  it('el encabezado conserva su aire: el ajuste es solo del teléfono', () => {
    conPantalla(800, 1280)
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
    expect(estilo(screen.getByTestId('catalogo-encabezado'))).toMatchObject({ paddingTop: space[3], paddingBottom: space[2], gap: space[3] })
    expect(estilo(screen.getByTestId('catalogo-conteo')).marginTop).toBeUndefined()
  })
})
