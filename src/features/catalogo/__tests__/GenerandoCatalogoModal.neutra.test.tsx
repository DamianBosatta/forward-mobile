import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { GenerandoCatalogoModal } from '../components/GenerandoCatalogoModal'

describe.each(TEMAS)('estética neutra: ventana de generar catálogo (%s)', (modo) => {
  it('es una ventana plana sobre superficie, sin borde ni sombra', async () => {
    conTema(modo)
    await render(<GenerandoCatalogoModal visible progreso={null} onCancel={jest.fn()} />)
    const s = estilo(screen.getByLabelText('Generando catálogo'))
    expect(s).toMatchObject({ borderRadius: radii.ventana, backgroundColor: themeColors[modo].surface })
    expect([s.borderWidth ?? 0, s.elevation ?? 0, s.shadowOpacity ?? 0]).toEqual([0, 0, 0])
  })
})
