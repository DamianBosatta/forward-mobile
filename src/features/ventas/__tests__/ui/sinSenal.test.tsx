// S11: a paused sale detail is not a blank screen.
import React from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { DetalleVenta } from '../../components/DetalleVenta'

jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), API_URL: 'https://api', api: { get: jest.fn(() => new Promise(() => {})) } }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }))
beforeEach(() => onlineManager.setOnline(false))
afterEach(() => { act(() => onlineManager.setOnline(true)) })
const volverLaSenal = () => act(async () => { onlineManager.setOnline(true) })

it('detalle de venta: sin señal y sin nada guardado lo dice, con Reintentar', async () => {
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [] } as never })
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DetalleVenta id="v9" /></QueryClientProvider>)
  expect(await screen.findByRole('header', { name: 'No pudimos cargar la venta' })).toBeTruthy()
  expect(screen.getByText(/no hay señal|sin conexión/i)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
})
