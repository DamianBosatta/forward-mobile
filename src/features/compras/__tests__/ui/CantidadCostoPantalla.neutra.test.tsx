import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { radii, themeColors } from '@/libs/theme'
import { cajaDe, conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { CantidadCostoPantalla } from '../../components/CantidadCostoPantalla'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(() => new Promise(() => {})) }, API_URL: '', ApiError: class extends Error {} }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))

const LINEA = { productoId: 'p1', nombre: 'Balde', cantidad: 2, unidad: 'Unidad', unidadesPorUnidad: 1, costoUnitario: 100 } as never

describe.each(TEMAS)('estética neutra: cantidad y costo (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(async () => {
    conTema(modo)
    await render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <CantidadCostoPantalla linea={LINEA} onClose={jest.fn()} onListo={jest.fn()} onQuitar={jest.fn()} />
      </QueryClientProvider>,
    )
  })

  it('el bloque de costo es una tarjeta plana', () => {
    const s = cajaDe(screen.getByText('Costo'))!
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: c.surface })
    expect([s.borderWidth ?? 0, s.elevation ?? 0]).toEqual([0, 0])
  })

  it('la cantidad usa el radio de campo de texto', () => {
    expect(estilo(screen.getByLabelText(/^unidades$/i)).borderRadius).toBe(radii.entradaDeTexto)
  })
})
