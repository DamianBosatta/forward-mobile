import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { PedidoDetalleModal } from '../components/PedidoDetalleModal'
import { formatImporte } from '@/core/ui/fw'
import { themeColors, useThemeStore } from '@/libs/theme'

let mockReducido = false
jest.mock('react-native-reanimated', () => {
  const real = jest.requireActual('react-native-reanimated')
  return new Proxy(real, { get: (t, k) => (k === 'useReducedMotion' ? () => mockReducido : t[k]) })
})
jest.mock('@/libs/api-client', () => ({
  useVenta: () => ({ data: { venta: { totalAmount: 1234567.89 }, detalles: [{ id: 'd1', cantidad: 2, productoNombre: 'Yerba' }], bultos: [] }, isLoading: false, isError: false }),
}))

describe.each(['light', 'dark'] as const)('PedidoDetalleModal (%s)', (tema) => {
  beforeEach(() => useThemeStore.setState({ mode: tema }))

  it('la cantidad de cada renglón va en un bloque neutro, sin teal', () => {
    render(<PedidoDetalleModal ventaId="v1" clienteNombre="Cliente" isVisible onClose={jest.fn()} />)
    const { Text, StyleSheet } = require('react-native')
    const cantidad = screen.UNSAFE_getAllByType(Text).find((t) => [t.props.children].flat().join('') === '2x')!
    expect(StyleSheet.flatten(cantidad.props.style).color).toBe(themeColors[tema].text)
    let bloque = cantidad.parent
    while (bloque && !StyleSheet.flatten(bloque.props.style)?.backgroundColor) bloque = bloque.parent
    expect(StyleSheet.flatten(bloque!.props.style).backgroundColor).toBe(themeColors[tema].surfaceAlt)
  })

  it('el total sale por el formateador de importes compartido, en pesos y sin centavos', () => {
    render(<PedidoDetalleModal ventaId="v1" clienteNombre="Cliente" isVisible onClose={jest.fn()} />)
    const esperado = formatImporte(1234567.89, { centavos: false })
    const textos = screen.UNSAFE_getAllByType(require('react-native').Text).map((t) => [t.props.children].flat().join(''))
    expect(textos).toContain(esperado)
  })
})

describe('PedidoDetalleModal: Reduce Motion (ME-R7-2)', () => {
  it('con Reduce Motion el fondo y la hoja no animan su entrada', () => {
    mockReducido = true
    const Animated = require('react-native-reanimated').default
    render(<PedidoDetalleModal ventaId="v1" clienteNombre="C" isVisible onClose={jest.fn()} />)
    const vistas = screen.UNSAFE_getAllByType(Animated.View)
    expect(vistas.length).toBeGreaterThan(0)
    expect(vistas.every((v) => v.props.entering === undefined)).toBe(true)
    mockReducido = false
  })
})
