// S11: a paused product sheet says "no signal".
import React from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { FichaProducto } from '../components/FichaProducto'

jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: jest.fn(async () => []), post: jest.fn(async () => []) } }))
beforeEach(() => onlineManager.setOnline(false))
afterEach(() => { act(() => onlineManager.setOnline(true)) })
const volverLaSenal = () => act(async () => { onlineManager.setOnline(true) })

it('ficha del producto: sin señal y sin nada guardado lo dice, con Reintentar', async () => {
  useAuthStore.setState({ user: { id: 'u1', roles: [], permissions: [] } as never })
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><FichaProducto productoId="p1" /></QueryClientProvider>)
  expect(await screen.findByRole('header', { name: 'No se pudo cargar el producto.' })).toBeTruthy()
  expect(screen.getByText(/no hay señal|sin conexión/i)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
})
