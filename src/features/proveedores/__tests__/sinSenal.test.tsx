// S11: the supplier file and its purchases tab say "no signal" when the query is paused.
import React from 'react'
import { onlineManager } from '@tanstack/react-query'
import { act, screen } from '@testing-library/react-native'
import { api } from '@/core/api/client'
import { FichaProveedor } from '../components/FichaProveedor'
import { ComprasDelProveedor } from '../components/ComprasDelProveedor'
import { conPermisos, renderConQuery } from '../../clientes/__testing__/ayuda'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(() => new Promise(() => {})) }, API_URL: '' }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))

beforeEach(() => {
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true }])
  onlineManager.setOnline(false)
})
afterEach(() => { act(() => onlineManager.setOnline(true)) })

it('ficha: sin señal y sin nada guardado lo dice, con Reintentar', async () => {
  renderConQuery(<FichaProveedor id="p1" />)
  expect(await screen.findByRole('header', { name: 'No se pudo abrir el proveedor.' })).toBeTruthy()
  expect(screen.getByText(/no hay señal|sin conexión/i)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
})

it('solapa Compras: sin señal no dice que no se le compró nada', () => {
  const compras = { data: undefined, error: null, isLoading: false, fetchStatus: 'paused' } as never
  renderConQuery(<ComprasDelProveedor compras={compras} />)
  expect(screen.getByText(/no hay señal|sin conexión/i)).toBeTruthy()
  expect(screen.queryByText('Todavía no se le compró nada.')).toBeNull()
})
