import React from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { maxFontScale, radii, space, themeColors, useThemeStore } from '@/libs/theme'
import { ConfirmModal } from '../ConfirmModal'
import { Button } from '../fw/Button'

const fondoDe = (texto: string) => {
  let nodo = screen.getByText(texto).parent
  while (nodo && StyleSheet.flatten(nodo.props.style)?.backgroundColor === undefined) nodo = nodo.parent
  return nodo ? StyleSheet.flatten(nodo.props.style).backgroundColor : undefined
}

describe.each(['light', 'dark'] as const)('ConfirmModal con los colores del tema (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => useThemeStore.setState({ mode: modo }))
  afterAll(() => useThemeStore.setState({ mode: 'system' }))

  const boton = (label: string) => screen.UNSAFE_getAllByType(Button).find((b) => b.props.label === label)!.props
  const vistas = () => screen.UNSAFE_root.findAll((n) => (n.type as unknown) === 'View').map((n) => StyleSheet.flatten(n.props.style) ?? {})
  const abrir = (extra: Partial<React.ComponentProps<typeof ConfirmModal>> = {}) =>
    render(<ConfirmModal visible title="Anular pedido" message="No se puede deshacer." confirmLabel="Anular" onConfirm={jest.fn()} onCancel={jest.fn()} {...extra} />)

  it('la tarjeta va plana en la superficie: radio de ventana, sin borde ni sombra, y el ícono con radio 12', () => {
    abrir()
    expect(fondoDe('Anular pedido')).toBe(c.surface)
    const carta = vistas().find((e) => e.width === '100%' && e.backgroundColor === c.surface)!
    expect(carta.borderRadius).toBe(radii.ventana)
    expect(carta.borderWidth).toBeUndefined()
    expect(carta.elevation).toBeUndefined()
    expect(carta.shadowOpacity).toBeUndefined()
    expect(vistas().find((e) => e.width === 64)?.borderRadius).toBe(radii.tarjetaPlana)
  })

  it('los botones son el Button compartido en `md`, apilados: confirmar arriba y cancelar abajo', () => {
    abrir()
    expect(boton('Anular')).toMatchObject({ variant: 'peligroFuerte', loading: false })
    expect(boton('Cancelar')).toMatchObject({ variant: 'secundario', disabled: false })
    expect([boton('Anular').size, boton('Cancelar').size]).toEqual([undefined, undefined])
    // El árbol queda cancelar y confirmar; `column-reverse` los dibuja al revés.
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Cancelar', 'Anular'])
    expect(vistas().some((e) => e.flexDirection === 'column-reverse' && e.gap === space[2])).toBe(true)
  })

  it('cada botón corre lo suyo y cargando no responde ninguno', () => {
    const onConfirm = jest.fn()
    const onCancel = jest.fn()
    const v = abrir({ onConfirm, onCancel })
    fireEvent.press(screen.getByRole('button', { name: 'Anular' }))
    fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }))
    expect([onConfirm.mock.calls.length, onCancel.mock.calls.length]).toEqual([1, 1])
    v.unmount()
    abrir({ onConfirm, onCancel, loading: true })
    expect(screen.getByRole('button', { name: 'Anular' }).props.accessibilityState).toMatchObject({ disabled: true, busy: true })
    expect(screen.getByRole('button', { name: 'Cancelar' }).props.accessibilityState).toMatchObject({ disabled: true })
    fireEvent.press(screen.getByRole('button', { name: 'Anular' }))
    fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }))
    expect([onConfirm.mock.calls.length, onCancel.mock.calls.length]).toEqual([1, 1])
  })

  const colores = (name: string) => [
    StyleSheet.flatten(screen.getByRole('button', { name }).props.style).backgroundColor,
    StyleSheet.flatten(screen.getByText(name).props.style).color,
  ]

  it('en `danger`, confirmar se dibuja en rojo pleno con texto blanco', () => {
    abrir({ variant: 'danger' })
    expect(colores('Anular')).toEqual([c.dangerStrong, c.onDangerStrong])
  })

  it('en `primary`, confirmar se dibuja como el botón principal', () => {
    abrir({ variant: 'primary' })
    expect(colores('Anular')).toEqual([c.primaryBg, c.primaryFg])
  })

  it.each(['success', 'warning', 'info', 'primary'] as const)('la variante %s confirma con el botón principal', (variant) => {
    abrir({ variant })
    expect(boton('Anular').variant).toBe('primario')
  })

  it('título y mensaje topean la letra del sistema', () => {
    abrir()
    expect(screen.getByText('Anular pedido').props.maxFontSizeMultiplier).toBe(maxFontScale)
    expect(screen.getByText('No se puede deshacer.').props.maxFontSizeMultiplier).toBe(maxFontScale)
  })

  it('un mensaje largo se desplaza dentro de un alto máximo y los botones quedan afuera', () => {
    abrir()
    const scroll = screen.UNSAFE_getByType(ScrollView)
    expect(scroll.findAll((n) => n.props.children === 'No se puede deshacer.').length).toBeGreaterThan(0)
    expect(scroll.findAllByType(Button)).toHaveLength(0)
    expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({ flexShrink: 1 })
    expect(vistas().find((e) => e.width === '100%' && e.backgroundColor === c.surface)!.maxHeight).toBe('90%')
  })

  it('el rol de alerta va en el texto, no en los botones', () => {
    abrir()
    expect(screen.getByText('No se puede deshacer.').props.accessibilityRole).toBe('alert')
    expect(screen.getByText('Anular pedido').props.accessibilityRole).toBeUndefined()
  })

  it('sin mensaje, la alerta es el título', () => {
    abrir({ message: undefined })
    expect(screen.getByText('Anular pedido').props.accessibilityRole).toBe('alert')
  })

  it('por defecto tocar el velo no hace nada', () => {
    abrir()
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull()
  })

  it('con `cerrarAlTocarElVelo`, tocar el velo cancela; cargando no', () => {
    const onCancel = jest.fn()
    const v = abrir({ onCancel, cerrarAlTocarElVelo: true })
    fireEvent.press(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    v.unmount()
    abrir({ onCancel, cerrarAlTocarElVelo: true, loading: true })
    fireEvent.press(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})

// Visual review MB-16: on tablet the dialog card does not stretch across the screen.
let mockAnchoPantalla = 1024
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockAnchoPantalla, height: 700, scale: 2, fontScale: 1 }),
}))

const tarjeta = (titulo: string) => {
  let nodo = screen.getByText(titulo).parent
  while (nodo && StyleSheet.flatten(nodo.props.style)?.borderRadius === undefined) nodo = nodo.parent
  return StyleSheet.flatten(nodo!.props.style)
}

describe.each(['light', 'dark'] as const)('ConfirmModal width (%s)', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))
  afterAll(() => useThemeStore.setState({ mode: 'system' }))

  it('tablet: the card is capped at 480 and centered', () => {
    mockAnchoPantalla = 1024
    render(<ConfirmModal visible title="Avisos" confirmLabel="Activar" onConfirm={jest.fn()} onCancel={jest.fn()} />)
    expect(tarjeta('Avisos')).toMatchObject({ width: '100%', maxWidth: 480, alignSelf: 'center' })
  })

  it('phone: the card has no cap, as before', () => {
    mockAnchoPantalla = 390
    render(<ConfirmModal visible title="Avisos" confirmLabel="Activar" onConfirm={jest.fn()} onCancel={jest.fn()} />)
    const e = tarjeta('Avisos')
    expect(e.width).toBe('100%')
    expect(e.maxWidth).toBeUndefined()
    expect(e.alignSelf).toBeUndefined()
  })
})
