import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { useThemeStore } from '@/libs/theme'
import { ClienteCard } from '../components/ClienteCard'
import { clienteDeLista } from '../__testing__/ayuda'

const AVISO = 'Ya pagó $ 4.000,00 al chofer, falta rendir'

describe.each(['light', 'dark'] as const)('ClienteCard: lo pagado al chofer sin rendir (tema %s)', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  describe.each(['fila', 'cartera', 'lista'] as const)('variante %s', (variante) => {
    it('muestra el aviso y deja el saldo tal como lo manda la API', () => {
      render(<ClienteCard cliente={clienteDeLista({ saldoAmount: 12500, pagadoAlChoferSinRendir: 4000 })} variante={variante} onPress={() => {}} />)
      expect(screen.getByText(AVISO)).toBeTruthy()
      expect(screen.getByText('$ 12.500,00')).toBeTruthy()
    })

    it.each([[null], [undefined], [0]])('sin aviso con %p (backend viejo o nada pendiente)', (monto) => {
      render(<ClienteCard cliente={clienteDeLista({ saldoAmount: 12500, pagadoAlChoferSinRendir: monto })} variante={variante} onPress={() => {}} />)
      expect(screen.queryByText(/al chofer/)).toBeNull()
    })

    it('sin permiso de saldo no se dice nada', () => {
      render(<ClienteCard cliente={clienteDeLista({ puedeVerSaldo: false, pagadoAlChoferSinRendir: 4000 })} variante={variante} onPress={() => {}} />)
      expect(screen.queryByText(/al chofer/)).toBeNull()
    })
  })
})

it('en la lista de Clientes el lector también dice lo que falta rendir', () => {
  render(<ClienteCard cliente={clienteDeLista({ saldoAmount: 12500, pagadoAlChoferSinRendir: 4000 })} variante="lista" onPress={() => {}} />)
  expect(screen.getByLabelText(/Me debe \$ 12\.500,00, Ya pagó \$ 4\.000,00 al chofer, falta rendir/)).toBeTruthy()
})
