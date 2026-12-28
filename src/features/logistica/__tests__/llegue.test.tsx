import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { themeColors } from '@/libs/theme'
import { Button } from '@/core/ui/fw'
import type { ParadaDto } from '@/libs/api-client/types'
import { LlegueParada } from '../consola/LlegueParada'
import { conTema, estilo } from '@/core/ui/fw/__testing__/tema'

jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [{ granted: false, canAskAgain: true }, jest.fn()] }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))

const parada = { id: 'p1', clienteNombre: 'Almacén Don Pepe', direccion: 'Av. Rivadavia 7420', cantidadBultos: 3 } as ParadaDto

describe.each(['light', 'dark'] as const)('pantalla Llegué (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('dice cuántas piezas son, con el término "piezas", y no ofrece escanear sin etiquetas del servidor (TODO API)', () => {
    render(<LlegueParada parada={parada} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={jest.fn()} />)
    expect(screen.getByText('Tenés 3 piezas para entregar acá')).toBeTruthy()
    expect(screen.getByLabelText('Pieza 2 de 3')).toBeTruthy()
    expect(screen.queryByLabelText('Escanear etiqueta')).toBeNull()
    expect(screen.queryByText(/bulto/i)).toBeNull()
  })

  it('tildar una pieza la marca con tilde (no solo color) y "Entregué todo" no pregunta por las sin tildar', async () => {
    const onEntregueTodo = jest.fn()
    render(<LlegueParada parada={parada} onVolver={jest.fn()} onEntregueTodo={onEntregueTodo} onNoPudeEntregar={jest.fn()} />)
    const fila = screen.getByLabelText('Pieza 1 de 3')
    expect(fila.props.accessibilityState.checked).toBe(false)
    await userEvent.press(fila)
    expect(screen.getByLabelText('Pieza 1 de 3').props.accessibilityState.checked).toBe(true)
    await userEvent.press(screen.getByLabelText('Entregué todo'))
    expect(onEntregueTodo).toHaveBeenCalledTimes(1)
  })

  it('"No pude entregar" sigue su camino; "Entregué todo" mide al menos 72 y "No pude entregar" al menos 64, y pueden crecer', async () => {
    const onNo = jest.fn()
    render(<LlegueParada parada={parada} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={onNo} />)
    await userEvent.press(screen.getByLabelText('No pude entregar'))
    expect(onNo).toHaveBeenCalledTimes(1)
    expectMinHeight(screen.getByLabelText('Entregué todo'), 72)
    // Dirección C: el secundario es `surface` con línea fina `borderStrong`; el texto va en `text`.
    expectMinHeight(screen.getByLabelText('No pude entregar'), 64)
    expect(estilo(screen.getByLabelText('No pude entregar')).backgroundColor).toBe(themeColors[tema].surface)
    expect(estilo(screen.getByLabelText('No pude entregar')).borderColor).toBe(themeColors[tema].borderStrong)
  })
})

/** A button is at least this tall and can grow with a large system font: never a fixed height. */
function expectMinHeight(boton: ReturnType<typeof screen.getByLabelText>, alto: number) {
  const estiloDelBoton = StyleSheet.flatten(boton.props.style)
  expect(estiloDelBoton.minHeight).toBe(alto)
  expect(estiloDelBoton.height).toBeUndefined()
}

describe('encabezado de "Llegué"', () => {
  beforeEach(() => conTema('light'))
  const textos = () => screen.getAllByText(/Rivadavia|Don Pepe/).map((t) => t.props.children)

  it('la dirección va primero y el cliente debajo', () => {
    render(<LlegueParada parada={parada} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={jest.fn()} />)
    expect(textos()).toEqual(['Av. Rivadavia 7420', 'Almacén Don Pepe'])
  })

  it('sin dirección queda el cliente una sola vez', () => {
    render(<LlegueParada parada={{ ...parada, direccion: '' }} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={jest.fn()} />)
    expect(textos()).toEqual(['Almacén Don Pepe'])
  })

  it('la dirección y el cliente usan hasta dos líneas para no cortarse', () => {
    render(<LlegueParada parada={parada} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={jest.fn()} />)
    expect(screen.getByRole('header', { name: 'Av. Rivadavia 7420' }).props.numberOfLines).toBe(2)
    expect(screen.getByText('Almacén Don Pepe').props.numberOfLines).toBe(2)
  })
})

describe('Button size', () => {
  it('md mide al menos 48 y xl al menos 72; ninguno fija el alto', () => {
    conTema('light')
    render(<><Button label="Normal" onPress={jest.fn()} /><Button label="Grande" size="xl" onPress={jest.fn()} /></>)
    expectMinHeight(screen.getByLabelText('Normal'), 48)
    expectMinHeight(screen.getByLabelText('Grande'), 72)
  })

  it('con bultos del servidor lista cada uno ("Bulto N") sin escanear; sin bultos no dice "Bulto"', () => {
    const conBultos = { ...parada, bultos: [{ id: 'b1', numero: 1 }, { id: 'b2', numero: 2 }, { id: 'b3', numero: 3 }] } as ParadaDto
    render(<LlegueParada parada={conBultos} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={jest.fn()} />)
    expect(screen.getByLabelText('Pieza 1 de 3 · Bulto 1')).toBeTruthy()
    expect(screen.getByLabelText('Pieza 3 de 3 · Bulto 3')).toBeTruthy()
    expect(screen.queryByLabelText('Escanear etiqueta')).toBeNull()
  })

  it('"Llamar cliente" llama al teléfono de la parada y sin teléfono queda apagado con su motivo', async () => {
    const onLlamar = jest.fn()
    const { unmount } = render(<LlegueParada parada={{ ...parada, telefono: '011 4555-1234' } as ParadaDto} onLlamarCliente={onLlamar} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={jest.fn()} />)
    await userEvent.press(screen.getByLabelText('Llamar cliente'))
    expect(onLlamar).toHaveBeenCalledTimes(1)
    expect(screen.queryByLabelText('Llamar a la empresa')).toBeNull()
    unmount()
    onLlamar.mockClear()
    render(<LlegueParada parada={{ ...parada, telefono: '' } as ParadaDto} onLlamarCliente={onLlamar} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={jest.fn()} />)
    expect(screen.getByLabelText('Llamar cliente').props.accessibilityState.disabled).toBe(true)
    expect(screen.getByText('Este cliente no tiene teléfono cargado.')).toBeTruthy()
    await userEvent.press(screen.getByLabelText('Llamar cliente'))
    expect(onLlamar).not.toHaveBeenCalled()
  })
})
