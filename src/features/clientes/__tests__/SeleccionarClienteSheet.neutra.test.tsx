import React from 'react'
import { StyleSheet } from 'react-native'
import { screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { cajaDe } from '@/core/ui/fw/__testing__/tema'
import { api } from '@/core/api/client'
import { SeleccionarClienteSheet } from '../components/SeleccionarClienteSheet'
import { conPermisos, pagina, renderConQuery } from '../__testing__/ayuda'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isLarge: false }) }))

it('the client picker search is a soft pill without border', () => {
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true }])
  ;(api.get as jest.Mock).mockResolvedValue(pagina([], 0))
  renderConQuery(<SeleccionarClienteSheet visible onClose={jest.fn()} onSelect={jest.fn()} onNuevoCliente={jest.fn()} />)
  const caja = cajaDe(screen.getByLabelText('Buscar cliente'))
  expect(caja).toMatchObject({ height: 48, borderRadius: radii.pastilla, backgroundColor: themeColors.light.surfaceAlt })
  expect(caja.borderWidth).toBeUndefined()
})

it('the client initials are grey with the text colour, as in the portfolio', async () => {
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true }])
  ;(api.get as jest.Mock).mockResolvedValue(pagina([{ id: 'c1', direccion: 'Tarantino 1898' }], 1))
  renderConQuery(<SeleccionarClienteSheet visible onClose={jest.fn()} onSelect={jest.fn()} onNuevoCliente={jest.fn()} />)
  const initials = await screen.findByText('T1')
  expect(StyleSheet.flatten(initials.props.style).color).toBe(themeColors.light.text)
  expect(cajaDe(initials).backgroundColor).toBe(themeColors.light.surfaceAlt)
})
