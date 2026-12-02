import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { themeColors } from '@/libs/theme'
import { BarraDeLaVenta } from '../../components/AccionesDeVenta'
import type { AccionesDeVenta } from '../../lib/accionesVenta'
import type { VentaDetalleDto } from '@/libs/api-client/types'

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))

const venta = (clienteTelefono: string | null) =>
  ({ venta: { id: 1, tipoOperacion: 'Pedido', codigoPedido: 'P-1', totalAmount: 100, totalCurrency: 'ARS', clienteTelefono } }) as unknown as VentaDetalleDto
const acciones = { cobrar: false } as unknown as AccionesDeVenta

describe.each(TEMAS)('BarraDeLaVenta (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('MV-12: WhatsApp without a valid phone uses the soft inactive palette, not a half-transparent cell', () => {
    render(<BarraDeLaVenta venta={venta(null)} acciones={acciones} conSaldo={false} onCobrar={jest.fn()} />)
    const celda = screen.getByRole('button', { name: 'WhatsApp' })
    const e = estilo(celda)
    expect(e.opacity ?? 1).toBe(1)
    expect(e.backgroundColor).toBe(themeColors[tema].surfaceAlt)
    expect(celda.props.accessibilityState).toMatchObject({ disabled: true })
  })

  it('keeps the PDF cell on the regular palette', () => {
    render(<BarraDeLaVenta venta={venta(null)} acciones={acciones} conSaldo={false} onCobrar={jest.fn()} />)
    expect(estilo(screen.getByRole('button', { name: 'PDF' })).backgroundColor).toBe(themeColors[tema].surface)
  })
})
