import React from 'react'
import { screen } from '@testing-library/react-native'
import { onlineManager } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { conPermisos, pagina, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { ElegirClienteCobro } from '../components/ElegirClienteCobro'
import { ElegirProveedorPago } from '../components/ElegirProveedorPago'

jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))

const get = api.get as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(15_000)

beforeEach(() => {
  jest.clearAllMocks()
  conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_CLIENTES', canRead: true }, { module: 'MOD_PAGOS', canRead: true }])
  get.mockImplementation(async () => pagina([], 0))
  onlineManager.setOnline(false)
})

afterEach(() => { onlineManager.setOnline(true) })

describe('elegir a quién se cobra o se paga: sin conexión no es una lista vacía', () => {
  it('la cartera sin red y sin nada guardado muestra "sin conexión" con Reintentar, no "no hay clientes"', async () => {
    renderConQuery(<ElegirClienteCobro seleccionadoId={null} onElegir={jest.fn()} onContinuar={jest.fn()} puedeCobrar />)

    expect(await screen.findByText('No pudimos cargar la cartera', {}, ESPERA)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(screen.queryByText('Todavía no hay clientes en tu cartera.')).toBeNull()
  })

  it('los proveedores sin red y sin nada guardado muestran "sin conexión" con Reintentar, no "no hay proveedores"', async () => {
    renderConQuery(<ElegirProveedorPago seleccionadoId={null} onElegir={jest.fn()} onContinuar={jest.fn()} puedePagar />)

    expect(await screen.findByText('No pudimos cargar los proveedores', {}, ESPERA)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(screen.queryByText('Todavía no hay proveedores.')).toBeNull()
  })

  it('con red y la lista realmente vacía sigue diciendo que no hay clientes ni proveedores', async () => {
    onlineManager.setOnline(true)
    renderConQuery(<ElegirClienteCobro seleccionadoId={null} onElegir={jest.fn()} onContinuar={jest.fn()} puedeCobrar />)
    expect(await screen.findByText('Todavía no hay clientes en tu cartera.', {}, ESPERA)).toBeTruthy()
    renderConQuery(<ElegirProveedorPago seleccionadoId={null} onElegir={jest.fn()} onContinuar={jest.fn()} puedePagar />)
    expect(await screen.findByText('Todavía no hay proveedores.', {}, ESPERA)).toBeTruthy()
  })
})
