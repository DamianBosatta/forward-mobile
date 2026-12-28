import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { radii, themeColors } from '@/libs/theme'
import { cajaDe, conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { DetalleDeStock } from '../components/DetalleDeStock'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(() => new Promise(() => {})) }, API_URL: '', ApiError: class extends Error {} }))

const ITEM = { id: 's1', productoId: 'p1', producto: 'Balde', cantidadActual: 7, cantidadDisponible: 7, cantidadReservada: 0, stockMinimo: 1, depositoId: 'd' } as never

describe.each(TEMAS)('estética neutra: detalle de stock (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(async () => {
    conTema(modo)
    await render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <DetalleDeStock item={ITEM} onCerrar={jest.fn()} veCostos={false} />
      </QueryClientProvider>,
    )
  })

  it('el stock físico y las cajas de datos son bloques planos sobre la hoja', () => {
    const fisico = cajaDe(screen.getByText('Stock Físico'))!
    const caja = cajaDe(screen.getAllByText(/^Reservado/)[0])!
    for (const s of [fisico, caja]) {
      expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: c.surfaceAlt })
      expect(s.borderWidth ?? 0).toBe(0)
    }
  })
})
