import React from 'react'
import { StyleSheet } from 'react-native'
import { screen } from '@testing-library/react-native'
import { FORM_MAX_WIDTH } from '@/core/ui/fw'
import { FichaProveedor } from '../components/FichaProveedor'
import { api } from '@/core/api/client'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../../clientes/__testing__/ayuda'

// P17 A / MC-35: en tablet la ficha del proveedor va en una columna de FORM_MAX_WIDTH; el teléfono no cambia.
// S8: si le entran, Cuenta y Datos van lado a lado, sin solapas, y Compras debajo.

let mockAncho = 390
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: mockAncho, isTablet: mockAncho >= 600, isTabletLandscape: mockAncho >= 900 }) }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))

const get = api.get as jest.Mock
const contenido = () => StyleSheet.flatten(screen.getByTestId('ficha-scroll').props.contentContainerStyle)

beforeEach(() => {
  mockAncho = 390
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true, canUpdate: true }, { module: 'MOD_CC', canRead: true }])
  get.mockImplementation(async (url: string) => (url.startsWith('/api/v1/Compras')
    ? pagina([], 0)
    : { ...clienteDeLista({ id: 'p1', razonSocial: 'Insumos del Sur SA', tipo: 'Proveedor' }), condicionesDeCompraFaltantes: [], condicionPago: { tipo: 'DiasDesdeFactura', dias: 30 } }))
})

describe('Ficha de proveedor: ancho', () => {
  it('en tablet vertical va en una columna centrada de FORM_MAX_WIDTH (640), con solapas', async () => {
    mockAncho = 800
    renderConQuery(<FichaProveedor id="p1" />)
    await screen.findByRole('header', { name: 'Insumos del Sur SA' })
    expect(contenido().maxWidth).toBe(FORM_MAX_WIDTH)
    expect(contenido().alignSelf).toBe('center')
    expect(screen.getByRole('radio', { name: 'Cuenta' })).toBeTruthy()
  })

  it('en tablet ancha, Cuenta y Datos van lado a lado sin solapas y Compras debajo', async () => {
    mockAncho = 1194
    renderConQuery(<FichaProveedor id="p1" />)
    await screen.findByRole('header', { name: 'Insumos del Sur SA' })
    expect(contenido().maxWidth).toBeUndefined()
    expect(screen.queryByRole('radio', { name: 'Datos' })).toBeNull()
    expect(screen.getByTestId('ficha-columnas')).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Contacto' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Compras recientes' })).toBeTruthy()
  })

  it.each([900, 1024])('al lado de la lista, con %i px no le entran dos columnas: quedan las solapas', async (ancho) => {
    mockAncho = ancho
    renderConQuery(<FichaProveedor id="p1" />)
    await screen.findByRole('header', { name: 'Insumos del Sur SA' })
    expect(screen.queryByTestId('ficha-columnas')).toBeNull()
    expect(screen.getByRole('radio', { name: 'Datos' })).toBeTruthy()
  })

  it('en teléfono no cambia: sin ancho máximo', async () => {
    renderConQuery(<FichaProveedor id="p1" />)
    await screen.findByRole('header', { name: 'Insumos del Sur SA' })
    expect(contenido().maxWidth).toBeUndefined()
  })
})

it('con letra grande las acciones y los botones del pie bajan de renglón en vez de cortar palabras', async () => {
  conPermisos([{ module: 'MOD_PROVEEDORES', canRead: true }, { module: 'MOD_CC', canRead: true }, { module: 'MOD_COMPRAS', canRead: true, canCreate: true }, { module: 'MOD_PAGOS', canRead: true, canCreate: true }])
  renderConQuery(<FichaProveedor id="p1" />)

  expect(StyleSheet.flatten((await screen.findByTestId('ficha-acciones')).props.style).flexWrap).toBe('wrap')
  expect(StyleSheet.flatten((await screen.findByTestId('ficha-pie-botones')).props.style).flexWrap).toBe('wrap')
})
