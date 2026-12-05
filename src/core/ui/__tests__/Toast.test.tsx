import React from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { themeColors, useThemeStore } from '@/libs/theme'
import { ToastProvider, useToast } from '../Toast'

function Disparador() {
  const { show } = useToast()
  return <Pressable accessibilityRole="button" accessibilityLabel="Avisar" onPress={() => show('Cobro registrado.', 'success')}><Text>x</Text></Pressable>
}

// D5b (2026-12-03, MV-01): el éxito va en el color de estado `success`, nunca en el teal de marca.
describe.each(['light', 'dark'] as const)('Toast de éxito (tema %s)', (modo) => {
  beforeEach(() => act(() => useThemeStore.setState({ mode: modo })))
  afterEach(() => { act(() => useThemeStore.setState({ mode: 'system' })) })

  it('se dibuja en success con texto ink', async () => {
    render(<ToastProvider><Disparador /></ToastProvider>)
    await userEvent.press(screen.getByRole('button', { name: 'Avisar' }))
    const mensaje = await screen.findByText('Cobro registrado.')
    expect(StyleSheet.flatten(mensaje.props.style).color).toBe(themeColors[modo].ink)
    // La tarjeta es el primer ancestro con relleno.
    let nodo = mensaje.parent
    while (nodo && !StyleSheet.flatten(nodo.props.style)?.backgroundColor) nodo = nodo.parent
    expect(StyleSheet.flatten(nodo?.props.style).backgroundColor).toBe(themeColors[modo].success)
  })
})
