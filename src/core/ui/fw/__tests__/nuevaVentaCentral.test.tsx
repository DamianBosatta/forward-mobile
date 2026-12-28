import React from 'react'
import { Text, View } from 'react-native'
import { render, screen, userEvent } from '@testing-library/react-native'
import { House, User } from 'lucide-react-native'
import { maxFontScale, themeColors } from '@/libs/theme'
import { useReducedMotion } from 'react-native-reanimated'
import { BottomBar, NuevaVentaCentral, ALTO_BARRA_CON_CENTRO, DIAMETRO_NUEVA_VENTA } from '../index'
import { TEMAS, conTema, estilo } from '../__testing__/tema'

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated')
  return { ...actual, __esModule: true, default: actual.default ?? actual, useReducedMotion: jest.fn(() => false) }
})
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))

afterEach(() => conTema('light'))
beforeEach(() => (useReducedMotion as jest.Mock).mockReturnValue(false))

const items = [
  { key: 'inicio', label: 'Mi día', icon: House, onPress: jest.fn() },
  { key: 'clientes', label: 'Clientes', icon: User, onPress: jest.fn() },
]

describe.each(TEMAS)('NuevaVentaCentral y BottomBar con botón central (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('es un botón "Nueva venta" de 84 pt, en fabBg, que responde al toque', async () => {
    const alTocar = jest.fn()
    render(<NuevaVentaCentral onPress={alTocar} />)
    const boton = screen.getByRole('button', { name: 'Nueva venta' })
    expect(estilo(boton)).toMatchObject({ width: DIAMETRO_NUEVA_VENTA, height: DIAMETRO_NUEVA_VENTA, backgroundColor: themeColors[tema].fabBg })
    await userEvent.press(boton)
    expect(alTocar).toHaveBeenCalledTimes(1)
  })

  it('muestra la etiqueta de la acción sobre el círculo (visible, sin tomar toques) y la usa de nombre accesible', () => {
    render(<NuevaVentaCentral onPress={jest.fn()} label="Nueva compra" />)
    expect(screen.getByTestId('nueva-venta-halo')).toBeTruthy()
    const etiqueta = screen.getByText('Nueva compra', { includeHiddenElements: true })
    expect(estilo(etiqueta)).toMatchObject({ color: themeColors[tema].text })
    expect(estilo(screen.getByTestId('nueva-venta-etiqueta', { includeHiddenElements: true }))).toMatchObject({ position: 'absolute' })
    expect(screen.getByTestId('nueva-venta-etiqueta', { includeHiddenElements: true }).props.pointerEvents).toBe('none')
    expect(screen.getByRole('button', { name: 'Nueva compra' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Nueva venta' })).toBeNull()
  })

  it('sin `label` sigue siendo "Nueva venta"', () => {
    render(<NuevaVentaCentral onPress={jest.fn()} />)
    expect(screen.getByText('Nueva venta', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Nueva venta' })).toBeTruthy()
  })

  it('con Reducir movimiento no dibuja el halo', () => {
    ;(useReducedMotion as jest.Mock).mockReturnValue(true)
    render(<NuevaVentaCentral onPress={jest.fn()} />)
    expect(screen.queryByTestId('nueva-venta-halo')).toBeNull()
  })

  it('la barra sube de alto solo con `center` y el botón con su etiqueta entra entero en sus límites', () => {
    const { rerender } = render(<BottomBar items={items} center={<Text>centro</Text>} />)
    expect(estilo(screen.getByLabelText('Acciones rápidas')).height).toBe(ALTO_BARRA_CON_CENTRO)
    // Android no entrega toques fuera del padre: el botón (84) más la etiqueta y el aire tienen que caber.
    expect(DIAMETRO_NUEVA_VENTA + 12).toBeLessThanOrEqual(ALTO_BARRA_CON_CENTRO)
    expect(screen.getByTestId('barra-centro')).toBeTruthy()
    rerender(<BottomBar items={items} />)
    expect(estilo(screen.getByLabelText('Acciones rápidas')).height).toBe(76)
    expect(screen.queryByTestId('barra-centro')).toBeNull()
  })

  it('keeps the label inside the bar at the largest font scale, so it never covers a list row', () => {
    render(<BottomBar items={items} center={<NuevaVentaCentral onPress={jest.fn()} />} />)
    const bar = estilo(screen.getByLabelText('Acciones rápidas'))
    const row = estilo(screen.getByTestId('barra-centro').parent!.parent!)
    const label = screen.getByTestId('nueva-venta-etiqueta', { includeHiddenElements: true })
    const text = estilo(screen.getByText('Nueva venta', { includeHiddenElements: true }))
    const circleBottom = (row.bottom as number) + ((row.height as number) - DIAMETRO_NUEVA_VENTA) / 2
    const labelHeight = (text.lineHeight as number) * maxFontScale + 4
    expect(circleBottom + (estilo(label).bottom as number) + labelHeight).toBeLessThanOrEqual(bar.height as number)
  })

  it('el botón central va entre los accesos y su toque llega', async () => {
    const alTocar = jest.fn()
    render(<BottomBar items={items} center={<NuevaVentaCentral onPress={alTocar} />} />)
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Mi día', 'Nueva venta', 'Clientes'])
    await userEvent.press(screen.getByRole('button', { name: 'Nueva venta' }))
    expect(alTocar).toHaveBeenCalledTimes(1)
  })

  it('keeps the items row 3 above the bottom edge with the centre button and 10 without it', () => {
    const bordeDeLaFila = () =>
      screen.UNSAFE_getAllByType(View).map((v) => estilo(v)).find((e) => e.position === 'absolute' && e.flexDirection === 'row' && e.alignItems === 'center')?.bottom
    const { rerender } = render(<BottomBar items={items} center={<NuevaVentaCentral onPress={jest.fn()} />} />)
    expect(bordeDeLaFila()).toBe(3)
    rerender(<BottomBar items={items} />)
    expect(bordeDeLaFila()).toBe(10)
  })
})
