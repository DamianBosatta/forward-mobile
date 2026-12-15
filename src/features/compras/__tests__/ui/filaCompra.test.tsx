import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { themeColors, useThemeStore } from '@/libs/theme'
import { ProductoCompraCard, type ProductoComprable } from '../../components/ProductoCompraCard'

const base: ProductoComprable = { id: 'p1', nombre: 'Shampoo Sedal 340 ml', marca: 'Sedal', codigoPropio: 'SED-0340', bultoContenido: 12, real: 148, disponible: 148, puedeVenderse: true }
const props = { onAgregar: jest.fn(), onAbrir: jest.fn() }
const linea = { productoId: 'p1', nombre: base.nombre, cantidad: 3, unidad: 'Bulto' as const, unidadesPorUnidad: 12, costoUnitario: 3920 }

describe.each(['light', 'dark'] as const)('renglón de la compra: el de la venta, con el bulto primero (%s)', (modo) => {
  beforeEach(() => { useThemeStore.setState({ mode: modo }); jest.clearAllMocks() })
  afterAll(() => useThemeStore.setState({ mode: 'system' }))

  it('lee el stock en bultos y suma "· ahora" solo con el stock en vivo', () => {
    const { rerender } = render(<ProductoCompraCard producto={base} {...props} />)
    expect(screen.getAllByText('12 bultos + 4 u.').length).toBeGreaterThan(0)
    expect(screen.getAllByTestId('stock-bultos-p1').length).toBeGreaterThan(0)
    rerender(<ProductoCompraCard producto={base} enVivo {...props} />)
    expect(screen.getAllByText('12 bultos + 4 u. · ahora').length).toBeGreaterThan(0)
  })

  it('sin stock lo dice en peligro; sin permiso de cantidades solo "Hay stock"', () => {
    const c = themeColors[modo]
    const { rerender } = render(<ProductoCompraCard producto={{ ...base, real: 0, disponible: 0, puedeVenderse: false }} {...props} />)
    expect(StyleSheet.flatten(screen.getByText('Sin stock').props.style).color).toBe(c.danger)
    rerender(<ProductoCompraCard producto={base} verCantidades={false} {...props} />)
    expect(screen.getByText('Hay stock')).toBeTruthy()
  })

  it('con la línea muestra el costo del bulto primero ("por bulto x 12") y la cantidad pedida', () => {
    render(<ProductoCompraCard producto={base} linea={linea} {...props} />)
    expect(screen.getByText('por bulto x 12')).toBeTruthy()
    expect(screen.getByText(/47\.040,00/)).toBeTruthy()
    expect(screen.getByText('3 bultos')).toBeTruthy()
  })

  it('una línea sin costo dice "Falta el costo" y no inventa uno', () => {
    render(<ProductoCompraCard producto={base} linea={{ ...linea, costoUnitario: null }} {...props} />)
    expect(screen.getByText('Falta el costo')).toBeTruthy()
    expect(screen.queryByText(/por bulto/)).toBeNull()
  })

  it('tocar el renglón agrega el producto; con línea abre "Cantidad y costo"', () => {
    const { rerender } = render(<ProductoCompraCard producto={base} {...props} />)
    fireEvent.press(screen.getByRole('button', { name: 'Agregar Shampoo Sedal 340 ml' }))
    expect(props.onAgregar).toHaveBeenCalledWith(base)
    rerender(<ProductoCompraCard producto={base} linea={linea} {...props} />)
    fireEvent.press(screen.getByRole('button', { name: 'Cantidad y costo de Shampoo Sedal 340 ml' }))
    expect(props.onAbrir).toHaveBeenCalledWith(linea)
  })
})
