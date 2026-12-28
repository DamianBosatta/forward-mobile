import React from 'react'
import { StatusBar } from 'expo-status-bar'
import { render, screen, userEvent } from '@testing-library/react-native'
import { VistaPreviaFoto } from '../VistaPreviaFoto'
import { conTema, TEMAS } from '../__testing__/tema'

describe.each(TEMAS)('VistaPreviaFoto (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('pregunta "¿Se lee bien?", dice qué mirar, avisa del zoom y ofrece Repetir y "Se ve bien, usar"', async () => {
    const onRepetir = jest.fn()
    const onUsar = jest.fn()
    render(<VistaPreviaFoto uri="file:///f.jpg" ayuda="Fijate que se vea la fecha." onRepetir={onRepetir} onUsar={onUsar} />)
    expect(screen.getByText('¿Se lee bien?')).toBeTruthy()
    expect(screen.getByText('Fijate que se vea la fecha. Podés hacer zoom.')).toBeTruthy()
    expect(screen.getByLabelText('Foto para revisar')).toBeTruthy()
    await userEvent.press(screen.getByText('Repetir'))
    expect(onRepetir).toHaveBeenCalledTimes(1)
    await userEvent.press(screen.getByText('Se ve bien, usar'))
    expect(onUsar).toHaveBeenCalledTimes(1)
  })

  it('asks for light status bar icons, because its panel is dark in both themes', () => {
    render(<VistaPreviaFoto uri="file:///f.jpg" ayuda="x" onRepetir={jest.fn()} onUsar={jest.fn()} />)
    expect(screen.UNSAFE_getByType(StatusBar).props.style).toBe('light')
  })

  it('muestra la advertencia solo cuando se la pasan', () => {
    const { rerender } = render(<VistaPreviaFoto uri="file:///f.jpg" ayuda="x" onRepetir={jest.fn()} onUsar={jest.fn()} />)
    expect(screen.queryByTestId('advertencia-foto')).toBeNull()
    rerender(<VistaPreviaFoto uri="file:///f.jpg" ayuda="x" advertencia="Revisá que se lea." onRepetir={jest.fn()} onUsar={jest.fn()} />)
    expect(screen.getByText('Revisá que se lea.')).toBeTruthy()
  })

  it('mientras sube (ocupado) no deja repetir ni usar de nuevo', async () => {
    const onRepetir = jest.fn()
    const onUsar = jest.fn()
    render(<VistaPreviaFoto uri="file:///f.jpg" ayuda="x" ocupado onRepetir={onRepetir} onUsar={onUsar} />)
    await userEvent.press(screen.getByText('Repetir'))
    expect(onRepetir).not.toHaveBeenCalled()
    expect(onUsar).not.toHaveBeenCalled()
  })
})
