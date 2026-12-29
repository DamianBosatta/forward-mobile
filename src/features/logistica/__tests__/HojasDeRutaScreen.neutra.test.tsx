import React from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { crearQueryClient } from '@/core/query/queryClient'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { HojasDeRutaScreen } from '../components/HojasDeRutaScreen'

jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false }) }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: {
    get: () => Promise.resolve([{ id: 'aaaaaaaa-1111', codigo: 'HR-1', choferNombre: 'Juan', vehiculoPatente: 'AB1', estado: 2, fechaSalida: '2026-10-30T11:00:00Z', cantidadParadas: 1 }]),
  },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }), useNavigation: () => ({ dispatch: jest.fn() }) }))
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))

describe.each(TEMAS)('Route sheet row, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('is a flat card without border', async () => {
    render(<QueryClientProvider client={crearQueryClient({ retry: false })}><HojasDeRutaScreen /></QueryClientProvider>)
    const e = estilo(await screen.findByRole('button', { name: /Hoja HR-1/ }))
    expect(e).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: themeColors[tema].surface })
    expect(e.borderWidth).toBeUndefined()
  })
})
