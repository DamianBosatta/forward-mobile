import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { TarjetaPedidoTablero } from '../TarjetaPedidoTablero'
import type { VentaTablero } from '../tablero'

const VENTA = {
  id: 'v1', codigoPedido: 'P-1', direccion: 'Alem 1', clienteNombre: 'Abel', vendedorNombre: 'Ana', metodoEntrega: 'Reparto',
  metodoEntregaNombre: 'Reparto', piezasCount: 2, itemsCount: 1, pasos: [],
} as unknown as VentaTablero

describe.each(TEMAS)('Board order card, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it.each([false, true])('is a flat card without border (done %s)', (hecho) => {
    render(<TarjetaPedidoTablero venta={VENTA} hoy="2026-12-26" onAbrir={jest.fn()} opciones={{ hecho }} />)
    const e = estilo(screen.getByTestId('tarjeta-v1'))
    expect(e.borderRadius).toBe(radii.tarjetaPlana)
    expect(e.borderWidth).toBeUndefined()
  })
})
