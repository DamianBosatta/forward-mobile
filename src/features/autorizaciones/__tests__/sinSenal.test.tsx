// S11: a paused authorization detail does not spin forever.
import React from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { DetalleAutorizacion } from '../components/DetalleAutorizacion'

jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: jest.fn(() => new Promise(() => {})), post: jest.fn() } }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false, isLarge: false }) }))
beforeEach(() => onlineManager.setOnline(false))
afterEach(() => { act(() => onlineManager.setOnline(true)) })
const volverLaSenal = () => act(async () => { onlineManager.setOnline(true) })

it('autorización: sin señal y sin nada guardado lo dice, con Reintentar', async () => {
  useAuthStore.setState({ user: { id: 'u1', roles: [], permissions: [{ module: 'MOD_VENTAS', canRead: true }] } } as never)
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
  expect(await screen.findByRole('header', { name: 'No se pudo cargar la venta.' })).toBeTruthy()
  expect(screen.getByText(/no hay señal|sin conexión/i)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
})
