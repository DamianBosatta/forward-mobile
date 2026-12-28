import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cajaDe } from '@/core/ui/fw/__testing__/tema'
import { ElegirClienteVenta } from '../components/ElegirClienteVenta'

jest.mock('@/features/clientes/hooks/useCartera', () => ({ useCartera: () => ({ clientes: [], isLoading: false, error: null, cargarMas: jest.fn(), totalCount: 0 }) }))
jest.mock('@/libs/api-client/socios', () => ({
  ...jest.requireActual('@/libs/api-client/socios'),
  useClientesRecientes: () => ({ data: undefined }),
  useLocalidades: () => ({ data: [] }),
}))

it('the "who are you selling to" search is a soft pill without border', () => {
  render(<QueryClientProvider client={new QueryClient()}><ElegirClienteVenta onElegir={jest.fn()} onNuevoCliente={jest.fn()} /></QueryClientProvider>)
  const caja = cajaDe(screen.getByLabelText('Buscar cliente'))
  expect(caja).toMatchObject({ height: 56, borderRadius: radii.pastilla, backgroundColor: themeColors.light.surfaceAlt })
  expect(caja.borderWidth).toBeUndefined()
})
