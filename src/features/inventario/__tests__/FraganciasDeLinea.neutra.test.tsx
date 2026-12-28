import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { FraganciasDeLinea } from '../components/FraganciasDeLinea'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(() => new Promise(() => {})) }, API_URL: '', ApiError: class extends Error {} }))

describe.each(TEMAS)('estética neutra: fragancias de la línea (%s)', (modo) => {
  it('el panel es una tarjeta plana', async () => {
    conTema(modo)
    await render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <FraganciasDeLinea linea={{ productoId: 'p1', producto: 'Aromatizante' } as never} onAbrirDetalle={jest.fn()} />
      </QueryClientProvider>,
    )
    const s = estilo(screen.getByLabelText('Fragancias de Aromatizante'))
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: themeColors[modo].surface })
    expect(s.borderWidth ?? 0).toBe(0)
  })
})
