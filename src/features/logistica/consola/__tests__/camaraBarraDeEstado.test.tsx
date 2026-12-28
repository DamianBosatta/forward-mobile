import React from 'react'
import { StatusBar } from 'expo-status-bar'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { CamaraChofer } from '../CamaraChofer'
import { reiniciarCamara } from '../../__testing__/camara'

jest.mock('expo-camera', () => require('@/features/logistica/__testing__/camara').expoCameraSimulada)

// The native module React Native calls (no type declarations, hence the require).
const NativeStatusBarManagerIOS = (require('react-native/Libraries/Components/StatusBar/NativeStatusBarManagerIOS') as { default: { setStyle: (style: string, animated: boolean) => void } }).default

/** React Native applies the merged status bar props on the next tick. */
const flush = () => act(() => new Promise<void>((resolve) => setImmediate(resolve)))

// The camera panel is dark in both themes: the light theme is where the dark icons could not be read.
it('status bar icons are light while the camera and its preview are open, and the app style comes back on close', async () => {
  conTema('light')
  reiniciarCamara()
  const setStyle = jest.spyOn(NativeStatusBarManagerIOS, 'setStyle')
  const Pantalla = ({ abierta }: { abierta: boolean }) => (
    <>
      <StatusBar style="dark" />
      <CamaraChofer visible={abierta} titulo="Foto del remito" onCerrar={jest.fn()} onFoto={jest.fn()} />
    </>
  )
  const estiloActual = () => setStyle.mock.calls.at(-1)?.[0]

  const { rerender } = render(<Pantalla abierta={false} />)
  await flush()
  expect(estiloActual()).toBe('dark-content')

  rerender(<Pantalla abierta />)
  await flush()
  expect(estiloActual()).toBe('light-content')

  await userEvent.press(await screen.findByLabelText('Sacar la foto'))
  await screen.findByText('¿Se lee bien?')
  await flush()
  expect(estiloActual()).toBe('light-content')

  rerender(<Pantalla abierta={false} />)
  await flush()
  expect(estiloActual()).toBe('dark-content')
})
