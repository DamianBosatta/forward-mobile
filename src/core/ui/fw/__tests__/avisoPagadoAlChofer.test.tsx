import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, useThemeStore } from '@/libs/theme'
import { AvisoPagadoAlChofer } from '..'

describe.each(['light', 'dark'] as const)('AvisoPagadoAlChofer (tema %s)', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('con monto dice cuánto pagó al chofer', () => {
    render(<AvisoPagadoAlChofer monto={12500} />)
    expect(screen.getByText('Ya pagó $ 12.500,00 al chofer, falta rendir')).toBeTruthy()
  })

  it('la línea de un pago dice que todavía no bajó la deuda', () => {
    render(<AvisoPagadoAlChofer monto={3000} variante="pago" />)
    expect(screen.getByText('Falta rendir: todavía no bajó la deuda · $ 3.000,00')).toBeTruthy()
  })

  it('la caja usa el radio de las tarjetas planas', () => {
    render(<AvisoPagadoAlChofer monto={500} testID="pagado" />)
    expect(screen.getByTestId('pagado')).toHaveStyle({ borderRadius: radii.tarjetaPlana })
  })

  it('compacto muestra el mismo texto', () => {
    render(<AvisoPagadoAlChofer monto={500} compacto />)
    expect(screen.getByText('Ya pagó $ 500,00 al chofer, falta rendir')).toBeTruthy()
  })

  it.each([[null], [undefined], [0], [-5], [NaN]])('no dibuja nada con %p', (monto) => {
    render(<AvisoPagadoAlChofer monto={monto as number | null | undefined} />)
    expect(screen.queryByText(/al chofer/)).toBeNull()
    expect(screen.queryByText(/Falta rendir/)).toBeNull()
  })
})
