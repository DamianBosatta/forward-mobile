import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { NuevoEventoSheet } from '../NuevoEventoSheet'

jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: () => Promise.resolve([]), post: jest.fn() } }))

const pintar = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><NuevoEventoSheet fecha="2026-10-22" onCerrar={jest.fn()} onCreado={jest.fn()} /></QueryClientProvider>)

describe.each(TEMAS)('NuevoEventoSheet, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('type rows: chosen with a 2 pt outline in text colour, the rest without, 56 pt and no fill', () => {
    pintar()
    const filas = within(screen.getByLabelText('Tipo de evento')).getAllByRole('radio')
    const base = { borderWidth: 2, backgroundColor: 'transparent', borderRadius: radii.contorno, minHeight: 56 }
    for (const fila of filas) {
      const elegida = fila.props.accessibilityState.checked
      expect(estilo(fila)).toMatchObject({ ...base, borderColor: elegida ? c.text : 'transparent' })
    }
    expect(filas.filter((f) => f.props.accessibilityState.checked)).toHaveLength(1)
  })

  it('weekday chips keep a neutral fill and take the outline when chosen', async () => {
    pintar()
    await userEvent.press(screen.getByRole('radio', { name: 'Todas las semanas' }))
    const dias = screen.getByLabelText('Días de la semana').findAll((n) => typeof n.type === 'string' && n.props.accessibilityState !== undefined)
    expect(dias.length).toBe(7)
    for (const dia of dias) {
      const elegido = dia.props.accessibilityState.checked ?? dia.props.accessibilityState.selected
      expect(estilo(dia)).toMatchObject({ borderWidth: 2, borderColor: elegido ? c.text : 'transparent', backgroundColor: c.surfaceAlt, borderRadius: radii.contorno, minHeight: 44 })
    }
  })
})
