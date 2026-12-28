import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { CondicionesPagoClienteEditor } from '../components/CondicionesPagoClienteEditor'

const FILAS = [{ tipo: '', plazo: '', predeterminada: true }] as never

describe.each(TEMAS)('estética neutra: condiciones de pago (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => conTema(modo))

  it('cada condición usa el radio de tarjeta y no dibuja borde a la vista', async () => {
    await render(<CondicionesPagoClienteEditor filas={FILAS} soloLectura={false} onChange={jest.fn()} />)
    expect(estilo(screen.getByTestId('condicion-0'))).toMatchObject({ borderRadius: radii.tarjetaPlana, borderColor: 'transparent' })
  })

  it('con error conserva el borde rojo', async () => {
    await render(<CondicionesPagoClienteEditor filas={FILAS} soloLectura={false} onChange={jest.fn()} errores={[{ tipo: 'Elegí una' }]} />)
    expect(estilo(screen.getByTestId('condicion-0'))).toMatchObject({ borderWidth: 1, borderColor: c.danger })
  })
})
