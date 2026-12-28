import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { TarjetaPedidoTablero } from '../TarjetaPedidoTablero'
import type { VentaTablero } from '../tablero'

const VENTA = {
  id: 'v1', codigoPedido: 'P-1', direccion: 'Tarantino 1898', clienteNombre: 'Abel', vendedorNombre: 'Ana', metodoEntrega: 'Reparto',
  metodoEntregaNombre: 'Reparto', piezasCount: 2, itemsCount: 1, hojaRutaCodigo: 'HR-7', pasos: [],
} as unknown as VentaTablero

describe.each(TEMAS)('TarjetaPedidoTablero (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]
  const tarjeta = () => estilo(screen.getByTestId('tarjeta-v1'))

  it('S8: empacado va en el verde de "hecho", con tilde y el bloque de piezas neutro', () => {
    render(<TarjetaPedidoTablero venta={VENTA} hoy="2026-12-26" onAbrir={jest.fn()} opciones={{ hecho: true, mostrarPiezas: true, mostrarHoja: true }} />)
    expect(tarjeta().backgroundColor).toBe(c.hechoFill)
    expect(screen.getAllByTestId('tarjeta-hecha', { includeHiddenElements: true }).length).toBeGreaterThan(0)
    expect(estilo(screen.getByText('Tarantino 1898')).color).toBe(c.onHecho)
    expect(estilo(screen.getByText('2 piezas')).color).toBe(c.text)
    expect(estilo(screen.getByTestId('bloque-piezas')).backgroundColor).toBe(c.surface)
  })

  it('sin hacer: neutra, sin tilde, y el bloque de piezas neutro', () => {
    render(<TarjetaPedidoTablero venta={VENTA} hoy="2026-12-26" onAbrir={jest.fn()} opciones={{ mostrarPiezas: true, mostrarHoja: true }} />)
    expect(tarjeta().backgroundColor).toBe(c.surface)
    expect(screen.queryAllByTestId('tarjeta-hecha', { includeHiddenElements: true })).toHaveLength(0)
    expect(estilo(screen.getByTestId('bloque-piezas')).backgroundColor).toBe(c.surfaceAlt)
    expect(estilo(screen.getByText('En hoja HR-7')).color).toBe(c.text)
  })
})
