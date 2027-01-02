// S11: a transfer without signal and nothing saved says so, not "no accounts".
import React from 'react'
import { onlineManager } from '@tanstack/react-query'
import { act, screen } from '@testing-library/react-native'
import { Transferencia } from '../components/Transferencia'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn(() => new Promise(() => {})), post: jest.fn() }, API_URL: '' }))

beforeEach(() => {
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }, { module: 'MOD_CC', canRead: true }])
  onlineManager.setOnline(false)
})
afterEach(() => { act(() => onlineManager.setOnline(true)) })

it('sin señal lo dice una vez y no afirma que no hay cuentas', async () => {
  renderConQuery(<Transferencia onListo={jest.fn()} />)
  expect(await screen.findByText(/no hay señal|sin conexión/i)).toBeTruthy()
  expect(screen.queryByText('No hay cuentas disponibles para elegir.')).toBeNull()
})
