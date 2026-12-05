/**
 * Audit 10, TZ-05: the trace id of a failed request is shown as selectable text with a "Copiar" button,
 * so the user can hand it to support. Without a trace id nothing extra is drawn.
 */
import React from 'react'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import * as Clipboard from 'expo-clipboard'
import { themeColors, useThemeStore } from '@/libs/theme'
import { EstadoDePantalla } from '../EstadoDePantalla'
import { CodigoDeSoporte } from '../CodigoDeSoporte'

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }))

const copiar = Clipboard.setStringAsync as jest.Mock
const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity as 1).filter(Boolean))

describe.each(['light', 'dark'] as const)('CodigoDeSoporte (%s)', (modo) => {
  beforeEach(() => {
    useThemeStore.setState({ mode: modo })
    copiar.mockClear()
  })

  it('shows the code as selectable text', () => {
    render(<CodigoDeSoporte traceId="00-abc123-def" />)
    const texto = screen.getByText('Código: 00-abc123-def')
    expect(texto.props.selectable).toBe(true)
    expect(flat(texto.props.style).color).toBe(themeColors[modo].textMuted)
  })

  it('"Copiar" puts exactly the trace id on the clipboard and confirms', async () => {
    render(<CodigoDeSoporte traceId="00-abc123-def" />)
    await userEvent.press(screen.getByRole('button', { name: 'Copiar el código de soporte' }))
    expect(copiar).toHaveBeenCalledTimes(1)
    expect(copiar).toHaveBeenCalledWith('00-abc123-def')
    expect(await screen.findByText('Copiado')).toBeTruthy()
  })

  it('the confirmation goes back to "Copiar" after a moment', async () => {
    jest.useFakeTimers()
    try {
      const u = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
      render(<CodigoDeSoporte traceId="t1" />)
      await u.press(screen.getByRole('button', { name: 'Copiar el código de soporte' }))
      expect(screen.getByText('Copiado')).toBeTruthy()
      act(() => { jest.advanceTimersByTime(2500) })
      expect(screen.getByText('Copiar')).toBeTruthy()
    } finally {
      jest.useRealTimers()
    }
  })

  it('without a trace id it draws nothing', () => {
    render(<CodigoDeSoporte traceId={undefined} />)
    expect(screen.toJSON()).toBeNull()
  })

  it('the touch target of the button is at least 44 pt', () => {
    render(<CodigoDeSoporte traceId="t1" />)
    expect(flat(screen.getByRole('button', { name: 'Copiar el código de soporte' }).props.style).height).toBeGreaterThanOrEqual(44)
  })
})

describe.each(['light', 'dark'] as const)('EstadoDePantalla con código (%s)', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('error state with a code shows it under the text', () => {
    render(<EstadoDePantalla tipo="error" titulo="No pudimos cargar el stock" codigoDeSoporte="trace-42" />)
    expect(screen.getByText('Código: trace-42')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Copiar el código de soporte' })).toBeTruthy()
  })

  it('without a code it looks exactly as before', () => {
    const sin = render(<EstadoDePantalla tipo="error" titulo="No pudimos cargar el stock" />).toJSON()
    screen.unmount()
    const conUndefined = render(<EstadoDePantalla tipo="error" titulo="No pudimos cargar el stock" codigoDeSoporte={undefined} />).toJSON()
    expect(conUndefined).toEqual(sin)
    expect(screen.queryByText(/Código/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Copiar el código de soporte' })).toBeNull()
  })
})
