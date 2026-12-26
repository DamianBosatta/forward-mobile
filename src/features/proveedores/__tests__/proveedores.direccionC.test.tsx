import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { fondoElegido, themeColors } from '@/libs/theme'
import { ProveedorCard } from '../components/ProveedorCard'

let mockModo: 'light' | 'dark' = 'light'
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockModo }))
jest.mock('@/core/auth/RequirePermission', () => ({ usePermissions: () => ({ canRead: () => false, canDo: () => false }) }))

const PROVEEDOR = { id: 'p1', razonSocial: 'Insumos del Sur SA' } as never

describe.each(['light', 'dark'] as const)('Proveedores, dirección C (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => { mockModo = modo })

  it.each([true, false])('la fila elegida (%s) usa la marca única de "elegido"', (seleccionado) => {
    render(<ProveedorCard proveedor={PROVEEDOR} seleccionado={seleccionado} onPress={jest.fn()} />)
    expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Insumos del Sur SA' }).props.style)).toMatchObject(fondoElegido(c, seleccionado, c.surface))
  })
})
