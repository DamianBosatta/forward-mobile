import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { RenglonDeStock } from '../components/RenglonDeStock'
import { FilaDeTabla, TarjetaDeLinea, TarjetaDeProducto } from '../components/TarjetaDeStock'
import { FraganciasDeLinea } from '../components/FraganciasDeLinea'

// A product whose PHYSICAL stock is below zero says so (web MarcaStockNegativo); the available number stays at 0 (C-017).

let mockVariantes: object[] = []
jest.mock('@/libs/api-client/productos', () => ({
  useVariantesProducto: () => ({ data: mockVariantes, isLoading: false, isError: false, error: null, dataUpdatedAt: 0 }),
}))

const item = (cantidadActual: number) => ({
  id: 'a', productoId: 'p', producto: 'Make Lavajean', codigoPropio: 'P1', cantidadActual, cantidadDisponible: 0,
  cantidadReservada: 0, cantidadVirtual: 0, stockMinimo: 0, enAlerta: false,
}) as never
const nada = () => {}

// Each piece with its accessibility label for a product without the mark (today's text, byte for byte).
const PIEZAS = [
  ['renglón del teléfono', () => RenglonDeStock, 'Make Lavajean, P1, Sin stock, 0 unidades, sin reservas', 'Stock negativo: -3'],
  ['tarjeta de producto', () => TarjetaDeProducto, 'Make Lavajean, disponible: 0, sin stock', 'Stock negativo: -3'],
  ['tarjeta de línea', () => TarjetaDeLinea, 'Make Lavajean, total en stock: 0', 'Stock negativo: -3'],
  ['fila de tabla', () => FilaDeTabla, 'Make Lavajean, P1', 'Stock negativo'],
] as const

describe.each(TEMAS)('marca de stock negativo (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  describe.each(PIEZAS)('%s', (_n, pieza, etiqueta, marca) => {
    const pintar = (actual: number) => {
      const Pieza = pieza() as React.ElementType
      render(<Pieza item={item(actual)} onPress={nada} abierta={false} onAlternar={nada} conDeposito={false} />)
    }

    it('con stock físico bajo cero muestra la marca con ícono, la dice al lector y no cambia el disponible', () => {
      pintar(-3)
      expect(screen.getByText(marca)).toBeTruthy()
      // With a large font the number has to stay readable: the text wraps instead of being cut.
      expect(screen.getByText(marca).props.numberOfLines).toBeUndefined()
      expect(screen.getByTestId('marca-stock-negativo')).toBeTruthy()
      expect(screen.getByRole('button', { name: `${etiqueta}, stock negativo: -3` })).toBeTruthy()
    })

    it.each([0, 5])('con stock físico %s no hay marca y la etiqueta es la de siempre', (actual) => {
      pintar(actual)
      expect(screen.queryByText(/Stock negativo/)).toBeNull()
      expect(screen.getByRole('button', { name: etiqueta })).toBeTruthy()
    })
  })

  describe('fragancias de una línea', () => {
    const abrir = (stockActual: number) => {
      mockVariantes = [{ id: 'v', nombre: 'Lavanda', fraganciaNombre: 'Lavanda', codigoPropio: 'F1', stockActual, stockDisponible: 0, stockReservado: 0, activo: true }]
      render(<FraganciasDeLinea linea={item(0)} onAbrirDetalle={nada} />)
    }

    it('la fragancia en negativo lleva la marca', () => {
      abrir(-2)
      expect(screen.getByText('Stock negativo: -2')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Lavanda, 0 disponibles, stock negativo: -2' })).toBeTruthy()
    })

    it('sin negativo, como hoy', () => {
      abrir(4)
      expect(screen.queryByText(/Stock negativo/)).toBeNull()
      expect(screen.getByRole('button', { name: 'Lavanda, 0 disponibles' })).toBeTruthy()
    })
  })
})
