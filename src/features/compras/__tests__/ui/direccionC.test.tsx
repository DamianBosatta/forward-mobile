import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { BORDE_ELEGIDO, fondoElegido, radii, themeColors } from '@/libs/theme'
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

  it('la cantidad cargada se marca como todo lo elegido, no en lima', () => {
    render(<ProductoCompraCard producto={PRODUCTO} linea={LINEA} onAgregar={jest.fn()} onAbrir={jest.fn()} />)
    expect(estilo(screen.getByTestId('fila-cantidad-p1', { includeHiddenElements: true }))).toMatchObject({ ...fondoElegido(c, true), borderRadius: radii.cantidad })
    expect(estilo(screen.getByText('1 u', { includeHiddenElements: true })).color).toBe(c.brandInk)
  })

  it('el punto "hay stock" es el verde de bien, no el de marca', () => {
    render(<ProductoCompraCard producto={PRODUCTO} onAgregar={jest.fn()} onAbrir={jest.fn()} />)
    expect(estilo(screen.getByTestId('stock-punto-p1', { includeHiddenElements: true })).backgroundColor).toBe(c.success)
  })

  it('el "+" va en contorno, igual al de ventas: el teal lleno queda para los botones', () => {
    render(<ProductoCompraCard producto={PRODUCTO} onAgregar={jest.fn()} onAbrir={jest.fn()} />)
    expect(estilo(screen.getByTestId('fila-mas-p1', { includeHiddenElements: true }))).toMatchObject({ backgroundColor: 'transparent', borderWidth: BORDE_ELEGIDO, borderColor: c.brand, borderRadius: radii.cantidad })
  })

  it('el depósito elegido lleva la marca de "elegido"', () => {
    render(<DepositoCompra depositos={[{ id: 'a', nombre: 'Central' }, { id: 'b', nombre: 'Sur' }]} depositoId="a" onDeposito={jest.fn()} puedeElegir />)
    expect(estilo(screen.getByRole('radio', { name: 'Central' }))).toMatchObject(fondoElegido(c, true, c.surface))
    expect(estilo(screen.getByRole('radio', { name: 'Sur' }))).toMatchObject(fondoElegido(c, false, c.surface))
    expect(estilo(screen.getByRole('radio', { name: 'Central' })).paddingHorizontal).toBe(16 - BORDE_ELEGIDO)
    expect(estilo(screen.getByText('Central')).color).toBe(c.brandInk)
  })
})
