import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { marcaDePastilla, radii, themeColors } from '@/libs/theme'
import { cajaDe, conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { formNuevo } from '../../lib/comprobante'
import { ComprobanteCampos } from '../../components/ComprobanteCampos'

describe.each(TEMAS)('estética neutra: campos del comprobante (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(async () => {
    conTema(modo)
    await render(<ComprobanteCampos form={formNuevo({}, '01/12/2026')} onCambio={jest.fn()} />)
  })

  it('las tarjetas son planas', () => {
    const s = cajaDe(screen.getByText('Comprobante'))!
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: c.surface })
    expect(s.borderWidth ?? 0).toBe(0)
  })

  it('la letra elegida y las demás son pastillas', () => {
    for (const [nombre, elegido] of [['A', true], ['B', false]] as const) {
      const opcion = screen.getByRole('radio', { name: nombre })
      expect(estilo(opcion)).toMatchObject({ borderRadius: radii.pastilla, ...marcaDePastilla(c, elegido).caja })
      expect(estilo(screen.getByText(nombre)).color).toBe(marcaDePastilla(c, elegido).texto)
    }
  })
})
