import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { NuevaTareaSheet } from '../NuevaTareaSheet'

jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: {
    get: (url: string) => Promise.resolve(url.startsWith('/api/v1/socios-comerciales')
      ? { items: [{ id: 'c1', direccion: 'Mitre 123', razonSocial: 'Kiosco Sol SRL' }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasNextPage: false }
      : []),
    post: jest.fn(),
  },
}))

describe.each(TEMAS)('NuevaTareaSheet rows, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('an unchosen row is transparent with a transparent 2 pt outline, radius 12 and 56 pt', async () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><NuevaTareaSheet fecha="2026-10-10" onCerrar={jest.fn()} onCreado={jest.fn()} /></QueryClientProvider>)
    await userEvent.press(screen.getByRole('radio', { name: 'Entrega' }))
    const fila = await screen.findByRole('button', { name: /Mitre 123/ })
    expect(estilo(fila)).toMatchObject({ borderWidth: 2, borderColor: 'transparent', backgroundColor: 'transparent', borderRadius: radii.contorno, minHeight: 56 })
  })
})
