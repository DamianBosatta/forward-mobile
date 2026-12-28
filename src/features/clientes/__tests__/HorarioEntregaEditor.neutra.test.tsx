import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { HorarioEntregaEditor } from '../components/HorarioEntregaEditor'

describe.each(TEMAS)('HorarioEntregaEditor, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('day chips take the 2 pt outline when chosen and keep their fill; the row has the content card radius', () => {
    render(<HorarioEntregaEditor filas={[{ dias: [1], desde: '08:00', hasta: '12:00' }]} onChange={jest.fn()} />)
    const base = { borderWidth: 2, borderRadius: radii.contorno, backgroundColor: c.surface2, width: 44, height: 44 }
    expect(estilo(screen.getByRole('button', { name: /lunes/i }))).toMatchObject({ ...base, borderColor: c.text })
    expect(estilo(screen.getByRole('button', { name: /martes/i }))).toMatchObject({ ...base, borderColor: 'transparent' })
    expect(estilo(screen.getByText('L')).color).toBe(c.text)
    expect(estilo(screen.getByTestId('horario-fila-0')).borderRadius).toBe(radii.tarjetaPlana)
  })
})
