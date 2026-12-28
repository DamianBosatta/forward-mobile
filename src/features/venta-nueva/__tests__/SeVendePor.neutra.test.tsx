import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { SeVendePor } from '../components/SeVendePor'
import { presentacionDe } from '../lib/presentacion'
import { producto } from '../__testing__/producto'

describe.each(TEMAS)('SeVendePor, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it.each([[true, 32], [false, 40]])('compact %s: chosen mode takes the 2 pt outline and the chips keep their height', (compacto, alto) => {
    render(<SeVendePor presentacion={presentacionDe(producto({ bultoContenido: 10 }))} modo="unidades" onCambiar={jest.fn()} compacto={compacto} />)
    const grupo = screen.getByLabelText('Se vende por')
    expect(estilo(grupo)).toMatchObject({ borderRadius: radii.contorno, backgroundColor: c.surface2 })
    expect(estilo(grupo).borderWidth).toBeUndefined()
    for (const b of screen.getAllByRole('button')) {
      const activo = b.props.accessibilityState.selected
      expect(estilo(b)).toMatchObject({ borderWidth: 2, borderColor: activo ? c.text : 'transparent', backgroundColor: 'transparent', borderRadius: radii.contorno, minHeight: alto })
    }
  })
})
