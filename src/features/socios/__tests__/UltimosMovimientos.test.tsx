import React from 'react'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen } from '@testing-library/react-native'
import { api } from '@/core/api/client'
import { formatImporte as $ } from '@/core/ui/fw'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { movSocio, paginaDeMovimientosSocio } from '@/features/cuentas/__testing__/servidor'
import { UltimosMovimientos } from '../components/UltimosMovimientos'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
const get = api.get as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(15_000)

const cuentas = { cuentaId: 'cTst', cuentaNormalId: 'cNor' }
const verTodos = jest.fn()
const ver = (enabled = true) => renderConQuery(<UltimosMovimientos socioId="c1" cuentas={cuentas} enabled={enabled} onVerTodos={verTodos} />)
const cuatro = [
  movSocio('m1', '2026-12-28T15:00:00Z', { referencia: 'Venta A00031', debe: 44400, vencimiento: '2027-01-11' }),
  movSocio('m2', '2026-12-22T15:00:00Z', { referencia: 'Cobro en efectivo', haber: 30000 }),
  movSocio('m3', '2026-12-10T15:00:00Z', { referencia: 'Venta A00018', debe: 45000 }),
  movSocio('m4', '2026-12-01T15:00:00Z', { referencia: 'Venta A00001', debe: 100 }),
]

describe.each(TEMAS)('UltimosMovimientos (%s)', (modo) => {
  beforeEach(() => {
    conTema(modo)
    jest.clearAllMocks()
    get.mockResolvedValue(paginaDeMovimientosSocio(cuatro))
  })

  it('muestra solo los 3 últimos, con signo, y "Ver todos"', async () => {
    await ver()
    expect(await screen.findByText('Venta A00031', {}, ESPERA)).toBeTruthy()
    expect(screen.getByText(`+ ${$(44400)}`)).toBeTruthy()
    expect(screen.getByText(`− ${$(30000)}`)).toBeTruthy()
    expect(screen.getByText('lun 28/12 · Vence 11 ene')).toBeTruthy()
    expect(screen.getByText('Venta A00018')).toBeTruthy()
    expect(screen.queryByText('Venta A00001')).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Ver todos' }))
    expect(verTodos).toHaveBeenCalledTimes(1)
  })

  it('mientras carga lo dice', async () => {
    get.mockReturnValue(new Promise(() => {}))
    await ver()
    expect(screen.getByLabelText('Cargando')).toBeTruthy()
  })

  it('sin señal y sin nada guardado lo dice, no "no hay", y carga solo al volver', async () => {
    act(() => onlineManager.setOnline(false))
    try {
      await ver()
      expect(await screen.findByText(/sin conexión/i, {}, ESPERA)).toBeTruthy()
      expect(screen.queryByText('No hay movimientos en esta cuenta.')).toBeNull()
      await act(async () => { onlineManager.setOnline(true) })
      expect(await screen.findByText('Venta A00031', {}, ESPERA)).toBeTruthy()
    } finally {
      act(() => onlineManager.setOnline(true))
    }
  })

  it('sin movimientos lo dice', async () => {
    get.mockResolvedValue(paginaDeMovimientosSocio([]))
    await ver()
    expect(await screen.findByText('No hay movimientos en esta cuenta.', {}, ESPERA)).toBeTruthy()
  })

  it('si falla, muestra el error y no dice que no hay', async () => {
    get.mockRejectedValue(new Error('boom'))
    await ver()
    expect(await screen.findByText(/No se pudieron cargar los movimientos|boom/, {}, ESPERA)).toBeTruthy()
    expect(screen.queryByText('No hay movimientos en esta cuenta.')).toBeNull()
  })

  it('sin permiso de ver la cuenta no pide ni muestra nada', async () => {
    await ver(false)
    expect(get).not.toHaveBeenCalled()
    expect(screen.queryByText('Últimos movimientos')).toBeNull()
  })
})
