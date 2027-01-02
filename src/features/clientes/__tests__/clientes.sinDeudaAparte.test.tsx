import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { formatImporte } from '@/core/ui/fw'
import { TotalDeCartera } from '@/features/socios/components/TotalDeCartera'
import { ClienteCard } from '../components/ClienteCard'
import { clienteDeLista, conPermisos } from '../__testing__/ayuda'

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))

const cliente = clienteDeLista({ saldoAmount: -700, saldoTstAmount: 0, saldoNormalAmount: -700, deudaAmount: 1000, saldoAFavorAmount: 300 })

it('el cliente sigue con su saldo neto aunque la fila traiga deuda y saldo a favor aparte', () => {
  conPermisos([{ module: 'MOD_CC', canRead: true }])
  render(<ClienteCard variante="lista" cliente={cliente} onPress={jest.fn()} />)

  expect(screen.getByText('Le debo')).toBeTruthy()
  expect(screen.getByText(formatImporte(700))).toBeTruthy()
  expect(screen.queryByText('A favor')).toBeNull()
  expect(screen.queryByText(formatImporte(1000))).toBeNull()
})

it('el total de clientes no muestra saldo a favor aparte', () => {
  render(<TotalDeCartera lado="cliente" saldoTotal={5000} total={2} />)

  expect(screen.getByText('Me deben en total')).toBeTruthy()
  expect(screen.queryByText('A favor')).toBeNull()
})
