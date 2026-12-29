import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react-native'
import { radii } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { BandejaAvisos } from '../BandejaAvisos'

jest.mock('expo-updates', () => ({ isEnabled: false, reloadAsync: jest.fn() }))
const aviso = (id: string) => ({ id, tipo: 'VentaAutorizada', severidad: 'Info', presentacion: 'Toast', leida: false, fechaCreacion: '2026-10-16T12:05:00Z', titulo: `Aviso ${id}`, mensaje: 'm' })
jest.mock('@/core/api/client', () => ({
  api: { get: () => Promise.resolve({ items: ['1', '2', '3', '4', '5'].map((i) => aviso(i)), noLeidas: 5, hayMas: false }), post: jest.fn() },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false }) }))
jest.mock('expo-router/react-navigation', () => ({ useNavigation: () => ({ dispatch: jest.fn() }), DrawerActions: { openDrawer: jest.fn() } }))

describe.each(TEMAS)('Notification tray, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('the expand row and the discard button use the new radii', async () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><BandejaAvisos /></QueryClientProvider>)
    expect(estilo(await screen.findByRole('button', { name: /^Ver \d+ más$/ }))).toMatchObject({ borderRadius: radii.tarjetaPlana, borderStyle: 'dashed' })
    expect(estilo(screen.getByRole('button', { name: 'Descartar todas' })).borderRadius).toBe(radii.botonRecto)
  })
})
