import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { PeriodoCalendario } from '../ControlesCalendario'

describe.each(TEMAS)('estética neutra: controles del calendario (%s)', (modo) => {
  it('"Hoy" es un botón recto con relleno neutro, sin borde', async () => {
    conTema(modo)
    await render(<PeriodoCalendario vista="semana" onVista={jest.fn()} titulo="Semana" onMover={jest.fn()} onHoy={jest.fn()} />)
    const s = estilo(screen.getByRole('button', { name: 'Hoy' }))
    expect(s).toMatchObject({ borderRadius: radii.botonRecto, backgroundColor: themeColors[modo].surfaceAlt })
    expect(s.borderWidth ?? 0).toBe(0)
  })
})
