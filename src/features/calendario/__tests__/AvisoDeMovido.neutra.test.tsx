import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { radii, themeColors } from '@/libs/theme'
import { cajaDe, conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { AvisoDeMovido } from '../AvisoDeMovido'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn() }, API_URL: '', ApiError: class extends Error {} }))

describe.each(TEMAS)('estética neutra: aviso de movido (%s)', (modo) => {
  it('es una tarjeta plana, sin borde ni sombra', async () => {
    conTema(modo)
    const movido = { id: '1', fecha: '2026-12-25', hora: '10:00:00', antes: {}, fechaOriginal: '2026-12-24', deshacer: 'x' } as never
    await render(<QueryClientProvider client={new QueryClient()}><AvisoDeMovido movido={movido} onCerrar={jest.fn()} /></QueryClientProvider>)
    const s = cajaDe(screen.getByText(/Quedó para/))!
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: themeColors[modo].surface })
    expect([s.borderWidth ?? 0, s.elevation ?? 0, s.shadowOpacity ?? 0]).toEqual([0, 0, 0])
  })
})
