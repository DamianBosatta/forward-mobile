import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { CantidadOfertaPantalla } from '../components/CantidadOfertaPantalla'
import { producto } from '../__testing__/producto'

jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), put: jest.fn(), post: jest.fn().mockResolvedValue([]) },
}))

describe.each(TEMAS)('CantidadOfertaPantalla, neutral look (%s)', (tema) => {
  beforeEach(() => {
    conTema(tema)
    useAuthStore.setState({ user: { roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 15 } as never })
  })
  const c = themeColors[tema]

  it('presentation and discount chips mark the chosen one with a 2 pt outline in text colour', async () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CantidadOfertaPantalla visible producto={producto({ bultoContenido: 10, disponible: 18 })} onClose={jest.fn()} onListo={jest.fn()} /></QueryClientProvider>)
    const grupo = screen.getByLabelText('Presentación')
    expect(estilo(grupo)).toMatchObject({ borderRadius: radii.contorno, backgroundColor: c.surface2 })
    expect(estilo(grupo).borderWidth).toBeUndefined()
    for (const b of within(grupo).getAllByRole('button')) {
      expect(estilo(b)).toMatchObject({ borderWidth: 2, borderRadius: radii.contorno, borderColor: b.props.accessibilityState.selected ? c.text : 'transparent', backgroundColor: 'transparent' })
    }
    await userEvent.press(screen.getByRole('button', { name: '5 %' }))
    expect(estilo(screen.getByRole('button', { name: '5 %' }))).toMatchObject({ borderWidth: 2, borderColor: c.text, backgroundColor: c.surface2, borderRadius: radii.contorno })
    expect(estilo(screen.getByRole('button', { name: '10 %' }))).toMatchObject({ borderWidth: 2, borderColor: 'transparent', backgroundColor: c.surface2 })
    expect(estilo(screen.getByText('5 %')).color).toBe(c.text)
  })
})
