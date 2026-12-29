import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { HeroSaldo, SaldosPorCuenta } from '../components/SaldoDelCliente'

describe.each(TEMAS)('estética neutra: saldo del cliente (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => conTema(modo))

  it('el saldo grande es una tarjeta plana', async () => {
    await render(<HeroSaldo saldo={1000} vencido={null} tope={null} disponible={null} accessibilityLabel="Saldo" />)
    const s = estilo(screen.getByTestId('hero-saldo'))
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: c.surface })
    expect(s.borderWidth ?? 0).toBe(0)
  })

  it('las dos cuentas son tarjetas planas', async () => {
    await render(<SaldosPorCuenta tst={1} normal={2} />)
    for (const rotulo of [/^Cuenta TST/, /^Cuenta Normal/]) {
      const s = estilo(screen.getByLabelText(rotulo))
      expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: c.surface })
      expect(s.borderWidth ?? 0).toBe(0)
    }
  })
})
