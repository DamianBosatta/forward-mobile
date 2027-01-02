import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { NuevoEventoSheet } from '../NuevoEventoSheet'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: () => Promise.resolve([]), post: (url: string, body: unknown) => mockPost(url, body) } }))

const guardarCon = async (monto: string) => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><NuevoEventoSheet fecha="2026-10-22" onCerrar={jest.fn()} onCreado={jest.fn()} /></QueryClientProvider>)
  await userEvent.type(screen.getByLabelText('Título'), 'Cobrar')
  if (monto !== '') await userEvent.type(screen.getByLabelText('Monto estimado (opcional)'), monto)
  await userEvent.press(screen.getByRole('button', { name: 'Guardar evento' }))
  await waitFor(() => expect(mockPost).toHaveBeenCalled())
  return mockPost.mock.calls[0]![1] as Record<string, unknown>
}

describe('NuevoEventoSheet: monto estimado (MF-02)', () => {
  beforeEach(() => mockPost.mockReset().mockResolvedValue('id'))

  it.each([
    ['1.500', 1500],
    ['1.500,50', 1500.5],
    ['1500', 1500],
    ['1500,5', 1500.5],
  ])('"%s" se guarda como %p', async (texto, monto) => {
    expect((await guardarCon(texto)).montoEstimado).toBe(monto)
  })

  it('sin monto no viaja', async () => {
    expect(await guardarCon('')).not.toHaveProperty('montoEstimado')
  })
})
