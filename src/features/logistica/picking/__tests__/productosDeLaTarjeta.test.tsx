import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { TarjetaPedidoTablero } from '../TarjetaPedidoTablero'
import type { VentaTablero } from '../tablero'

const venta = (o: Record<string, unknown>) => ({
  id: 'v1', codigoPedido: 'A00417', direccion: 'Juan B. Justo 6376', clienteNombre: 'Autoservicio Carlos', vendedorNombre: 'Emanuel Parraquini',
  estado: 2, metodoEntrega: 1, metodoEntregaNombre: 'LogisticaPropia', fechaEntrega: '2026-10-09T13:00:00Z', version: 1,
  piezasCount: 0, itemsCount: 1, unidadesCount: 1, ...o,
}) as unknown as VentaTablero

describe.each(TEMAS)('MV-06: la tarjeta del tablero cuenta productos, no "ítems" (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const pintar = (v: VentaTablero) => render(<TarjetaPedidoTablero venta={v} hoy="2026-10-09" opciones={{ mostrarItems: true }} onAbrir={jest.fn()} />)

  it('singular: "1 producto · 1 unidad"', () => {
    pintar(venta({}))
    expect(screen.getByText('1 producto · 1 unidad')).toBeTruthy()
  })

  it('plural: "3 productos · 20 unidades"', () => {
    pintar(venta({ itemsCount: 3, unidadesCount: 20 }))
    expect(screen.getByText('3 productos · 20 unidades')).toBeTruthy()
    expect(screen.queryByText(/ítem/i)).toBeNull()
  })
})
