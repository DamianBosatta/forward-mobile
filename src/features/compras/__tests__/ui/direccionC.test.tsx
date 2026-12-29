import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { GROSOR_CONTORNO, marcaDeContorno, radii, themeColors } from '@/libs/theme'
import { DepositoCompra } from '../../components/RecepcionCompra'
import { ProductoCompraCard } from '../../components/ProductoCompraCard'
import type { LineaCompra } from '../../lib/lineaCompra'

let mockModo: 'light' | 'dark' = 'light'
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockModo }))

const estilo = (e: { props: { style?: unknown } }) => StyleSheet.flatten(e.props.style as never) as Record<string, unknown>

const PRODUCTO = { id: 'p1', nombre: 'Aceite girasol', precioCompraBase: 100, bultoContenido: 12, real: 148, disponible: 148, puedeVenderse: true } as never
const LINEA = { productoId: 'p1', unidad: 'Unidad', cantidad: 1, costoUnitario: 100 } as unknown as LineaCompra

describe.each(['light', 'dark'] as const)('Compras, dirección C (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => { mockModo = modo })

  it('la cantidad cargada va en un círculo del color de los botones, no en lima', () => {
    render(<ProductoCompraCard producto={PRODUCTO} linea={LINEA} onAgregar={jest.fn()} onAbrir={jest.fn()} />)
    expect(estilo(screen.getByTestId('fila-cantidad-p1', { includeHiddenElements: true }))).toMatchObject({ backgroundColor: c.primaryBg, borderRadius: radii.pastilla })
    expect(estilo(screen.getByTestId('fila-cantidad-p1', { includeHiddenElements: true })).borderWidth ?? 0).toBe(0)
    expect(estilo(screen.getByText('1 u', { includeHiddenElements: true })).color).toBe(c.primaryFg)
  })

  it('el punto "hay stock" es el verde de bien, no el de marca', () => {
    render(<ProductoCompraCard producto={PRODUCTO} onAgregar={jest.fn()} onAbrir={jest.fn()} />)
    expect(estilo(screen.getByTestId('stock-punto-p1', { includeHiddenElements: true })).backgroundColor).toBe(c.success)
  })

  it('el "+" va en un círculo gris sin contorno, igual al de ventas: el relleno de los botones no se usa para agregar', () => {
    render(<ProductoCompraCard producto={PRODUCTO} onAgregar={jest.fn()} onAbrir={jest.fn()} />)
    expect(estilo(screen.getByTestId('fila-mas-p1', { includeHiddenElements: true }))).toMatchObject({ backgroundColor: c.surfaceAlt, borderRadius: radii.pastilla })
    expect(estilo(screen.getByTestId('fila-mas-p1', { includeHiddenElements: true })).borderWidth ?? 0).toBe(0)
  })

  it('el depósito elegido lleva la marca de "elegido"', () => {
    render(<DepositoCompra depositos={[{ id: 'a', nombre: 'Central' }, { id: 'b', nombre: 'Sur' }]} depositoId="a" onDeposito={jest.fn()} puedeElegir />)
    expect(estilo(screen.getByRole('radio', { name: 'Central' }))).toMatchObject(marcaDeContorno(c, true, c.surface))
    expect(estilo(screen.getByRole('radio', { name: 'Sur' }))).toMatchObject(marcaDeContorno(c, false, c.surface))
    expect(estilo(screen.getByRole('radio', { name: 'Central' })).paddingHorizontal).toBe(16 - GROSOR_CONTORNO)
    expect(estilo(screen.getByText('Central')).color).toBe(c.text)
  })
})
