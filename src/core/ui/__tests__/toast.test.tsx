import React from 'react'
import { StyleSheet, Text } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { CheckCircle2 } from 'lucide-react-native'
import { radii, themeColors, useThemeStore } from '@/libs/theme'
import { ToastProvider, useToast, type ToastVariant } from '../Toast'

function Disparador({ variante }: { variante: ToastVariant }) {
  const toast = useToast()
  return <Text onPress={() => toast.show('Listo', variante)}>disparar</Text>
}

const avisar = (variante: ToastVariant) => {
  render(<ToastProvider><Disparador variante={variante} /></ToastProvider>)
  act(() => { fireEvent.press(screen.getByText('disparar')) })
}
const tarjeta = () => {
  let nodo = screen.getByText('Listo').parent
  while (nodo && StyleSheet.flatten(nodo.props.style)?.backgroundColor === undefined) nodo = nodo.parent
  return StyleSheet.flatten(nodo!.props.style)
}
const colorDelTexto = () => StyleSheet.flatten(screen.getByText('Listo').props.style).color

describe.each(['light', 'dark'] as const)('Toast (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => { jest.useFakeTimers(); useThemeStore.setState({ mode: modo }) })
  afterEach(() => { act(() => { jest.runOnlyPendingTimers() }); jest.useRealTimers() })
  afterAll(() => useThemeStore.setState({ mode: 'system' }))

  it.each(['success', 'error', 'info'] as const)('%s: con el contorno, la tarjeta mide lo de siempre (20 a los lados, 16 arriba y abajo)', (variante) => {
    avisar(variante)
    const e = tarjeta()
    expect(Number(e.borderWidth) + Number(e.paddingHorizontal)).toBe(20)
    expect(Number(e.borderWidth) + Number(e.paddingVertical)).toBe(16)
  })

  it('el radio es el de las tarjetas planas y no lleva sombra', () => {
    avisar('info')
    expect(tarjeta()).toMatchObject({ borderRadius: radii.tarjetaPlana })
    expect(tarjeta().elevation).toBeUndefined()
  })

  it('éxito: el aviso suave de éxito, como Notice, nunca el relleno pleno de los botones', () => {
    avisar('success')
    const { fondo, borde, icono, texto } = c.aviso.exito
    expect(tarjeta()).toMatchObject({ backgroundColor: fondo, borderColor: borde, borderWidth: 1 })
    expect(colorDelTexto()).toBe(texto)
    expect(screen.UNSAFE_getByType(CheckCircle2).props.color).toBe(icono)
  })

  it.each([
    ['error', c.dangerFill, c.onState],
    ['info', c.surfaceAlt, c.text],
  ] as const)('%s: mismo relleno y texto de siempre', (variante, fondo, texto) => {
    avisar(variante)
    expect(tarjeta().backgroundColor).toBe(fondo)
    expect(colorDelTexto()).toBe(texto)
  })
})
