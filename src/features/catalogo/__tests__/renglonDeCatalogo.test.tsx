import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { themeColors } from '@/libs/theme'
import { RenglonDeCatalogo } from '../components/RenglonDeCatalogo'
import { EncabezadoDeMarca } from '../components/EncabezadoDeMarca'
import { agruparPorMarca, SIN_MARCA } from '../lib/agrupacion'
import type { ProductoDeTarjeta } from '../lib/presentacion'

jest.mock('expo-image', () => ({ Image: () => null }))

const prod = (extra: Partial<ProductoDeTarjeta> = {}): ProductoDeTarjeta =>
  ({ id: 'p1', nombre: 'Shampoo Sedal Ceramidas 340 ml', codigoPropio: 'SED-0340', marca: 'Sedal', precioVenta: 4850, ...extra }) as ProductoDeTarjeta

describe('agruparPorMarca', () => {
  it('groups by brand alphabetically with a counter, "Sin marca" last, and orders by name inside a brand', () => {
    const filas = agruparPorMarca([
      { id: '1', nombre: 'Shampoo', marca: 'Sedal' },
      { id: '2', nombre: 'Jabón', marca: null },
      { id: '3', nombre: 'Lavandina', marca: 'Ayudín' },
      { id: '4', nombre: 'Acondicionador', marca: 'Sedal' },
      { id: '5', nombre: 'Detergente', marca: '  ' },
    ])
    expect(filas.map((f) => (f.tipo === 'marca' ? `${f.marca}:${f.cuenta}` : f.item.id))).toEqual([
      'Ayudín:1', '3', 'Sedal:2', '4', '1', `${SIN_MARCA}:2`, '5', '2',
    ])
  })

  it('an empty list has no rows', () => {
    expect(agruparPorMarca([])).toEqual([])
  })
})

describe.each(['light', 'dark'] as const)('RenglonDeCatalogo (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('says "Hay stock" with the success dot, the price and "por unidad"; touch target of at least 44 pt', () => {
    render(<RenglonDeCatalogo producto={prod()} disponible onPress={jest.fn()} />)
    expect(screen.getByText('Hay stock')).toBeTruthy()
    expect(screen.getByText('por unidad')).toBeTruthy()
    expect(screen.getByText(/4\.850/)).toBeTruthy()
    expect(estilo(screen.getByTestId('stock-punto-p1')).backgroundColor).toBe(themeColors[tema].success)
    expect(estilo(screen.getByTestId('renglon-p1')).minHeight).toBeGreaterThanOrEqual(44)
  })

  it('without stock says it in writing, in the danger color', () => {
    render(<RenglonDeCatalogo producto={prod()} disponible={false} onPress={jest.fn()} />)
    expect(screen.getByText('Sin stock')).toBeTruthy()
    expect(estilo(screen.getByTestId('stock-punto-p1')).backgroundColor).toBe(themeColors[tema].dangerFill)
  })

  it('no server answer: no dot and no stock text (nothing is invented)', () => {
    render(<RenglonDeCatalogo producto={prod()} onPress={jest.fn()} />)
    expect(screen.queryByText('Hay stock')).toBeNull()
    expect(screen.queryByText('Sin stock')).toBeNull()
    expect(screen.queryByTestId('stock-punto-p1')).toBeNull()
  })

  // Decisión del dueño (15-12): el catálogo solo dice si hay; borde verde con stock, rojo sin stock (el texto sigue).
  it('with stock the card has a thin green border; the "Hay stock" text stays', () => {
    render(<RenglonDeCatalogo producto={prod()} disponible onPress={jest.fn()} />)
    const e = estilo(screen.getByTestId('renglon-p1'))
    expect(e.borderColor).toBe(themeColors[tema].success)
    expect(e.borderWidth).toBeGreaterThanOrEqual(1)
    expect(e.borderWidth).toBeLessThanOrEqual(1.5)
    expect(screen.getByText('Hay stock')).toBeTruthy()
  })

  it('without stock the card has a thin red border; the "Sin stock" text stays', () => {
    render(<RenglonDeCatalogo producto={prod()} disponible={false} onPress={jest.fn()} />)
    const e = estilo(screen.getByTestId('renglon-p1'))
    expect(e.borderColor).toBe(themeColors[tema].danger)
    expect(e.borderWidth).toBeGreaterThanOrEqual(1)
    expect(e.borderWidth).toBeLessThanOrEqual(1.5)
    expect(screen.getByText('Sin stock')).toBeTruthy()
  })

  it('no server answer: no stock border (nothing is invented)', () => {
    render(<RenglonDeCatalogo producto={prod()} onPress={jest.fn()} />)
    expect(estilo(screen.getByTestId('renglon-p1')).borderColor).not.toBe(themeColors[tema].success)
    expect(estilo(screen.getByTestId('renglon-p1')).borderColor).not.toBe(themeColors[tema].danger)
  })

  it('a new product carries the "Nuevo" tag', () => {
    render(<RenglonDeCatalogo producto={prod({ novedad: 'Nuevo' })} disponible onPress={jest.fn()} />)
    expect(screen.getByText('Nuevo')).toBeTruthy()
  })

  it('a changed price shows the variation instead of "por unidad"', () => {
    render(<RenglonDeCatalogo producto={prod({ novedad: 'PrecioNuevo', variacionPorcentaje: 8.5 })} disponible onPress={jest.fn()} />)
    expect(screen.getByText(/▲/)).toBeTruthy()
    expect(screen.queryByText('por unidad')).toBeNull()
  })
})

describe('EncabezadoDeMarca', () => {
  it('reads as a header with the brand and its count', () => {
    render(<EncabezadoDeMarca marca="Sedal" cuenta={3} />)
    expect(screen.getByRole('header', { name: 'Sedal, 3 productos' })).toBeTruthy()
  })
})
