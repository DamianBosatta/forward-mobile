import React from 'react'
import { Text } from 'react-native'
import { fireEvent, render, screen, userEvent } from '@testing-library/react-native'
import { themeColors, useThemeStore } from '@/libs/theme'
import { HojaDeEdicion } from '../components/HojaDeEdicion'
import { ElegirQueCambiar, faltaCorregir } from '../components/ElegirQueCambiar'

const mockDims = jest.fn(() => ({ width: 390, height: 844, scale: 1, fontScale: 1 }))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))

const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity as 1).filter(Boolean))
const base = { titulo: 'Editar contacto', onCerrar: jest.fn(), cargando: false, errorDeCarga: null, onReintentar: jest.fn() }

beforeEach(() => jest.clearAllMocks())

describe.each(['light', 'dark'] as const)('tema %s', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('el título usa el color de texto de ese tema', () => {
    render(<HojaDeEdicion {...base}><Text>x</Text></HojaDeEdicion>)
    expect(flat(screen.getByText('Editar contacto').props.style).color).toBe(themeColors[modo].text)
  })
})

describe.each(['light', 'dark'] as const)('sin señal, tema %s', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it.each([390, 1024])('con el guardado en espera lo dice, no deja repetirlo y deja cerrar (ancho %i)', (width) => {
    mockDims.mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 })
    const onCerrar = jest.fn()
    render(<HojaDeEdicion {...base} onCerrar={onCerrar} guardando enPausa onGuardar={jest.fn()}><Text>x</Text></HojaDeEdicion>)
    expect(screen.getByText('1 acción espera señal. Se envía sola cuando vuelva la conexión.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar' }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }))
    fireEvent.press(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onCerrar).toHaveBeenCalled()
  })

  it.each([390, 1024])('sin detalle guardado muestra el estado sin conexión y deja reintentar (ancho %i)', (width) => {
    mockDims.mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 })
    const onReintentar = jest.fn()
    render(<HojaDeEdicion {...base} cargando sinConexion onReintentar={onReintentar} onGuardar={jest.fn()}><Text>x</Text></HojaDeEdicion>)
    expect(screen.getByText(/no hay señal/i)).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onReintentar).toHaveBeenCalled()
  })
})

describe('HojaDeEdicion', () => {
  it('dos toques seguidos guardan una sola vez', () => {
    const onGuardar = jest.fn(() => new Promise<void>(() => undefined))
    render(<HojaDeEdicion {...base} onGuardar={onGuardar}><Text>x</Text></HojaDeEdicion>)
    const boton = screen.getByRole('button', { name: 'Guardar' })
    fireEvent.press(boton)
    fireEvent.press(boton)
    expect(onGuardar).toHaveBeenCalledTimes(1)
  })

  it('mientras carga no muestra el contenido ni deja guardar', () => {
    const onGuardar = jest.fn()
    render(<HojaDeEdicion {...base} cargando onGuardar={onGuardar}><Text>contenido</Text></HojaDeEdicion>)
    expect(screen.queryByText('contenido')).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'Guardar' }))
    expect(onGuardar).not.toHaveBeenCalled()
  })

  it('si no cargó, lo dice y deja reintentar', async () => {
    const onReintentar = jest.fn()
    render(<HojaDeEdicion {...base} errorDeCarga="Sin conexión." onReintentar={onReintentar} onGuardar={jest.fn()}><Text>x</Text></HojaDeEdicion>)
    expect(screen.getByText('Sin conexión.')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onReintentar).toHaveBeenCalled()
  })

  it('en tablet la hoja es un diálogo de ancho acotado', () => {
    mockDims.mockReturnValue({ width: 1024, height: 768, scale: 1, fontScale: 1 })
    render(<HojaDeEdicion {...base}><Text>x</Text></HojaDeEdicion>)
    expect(flat(screen.getByLabelText('Editar contacto').props.style).maxWidth).toBe(600)
  })

  it('sin onGuardar no hay pie', () => {
    render(<HojaDeEdicion {...base}><Text>x</Text></HojaDeEdicion>)
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull()
  })
})

describe('ElegirQueCambiar', () => {
  it('lista los bloques permitidos y «Todos los datos»', async () => {
    const onElegir = jest.fn()
    const onTodos = jest.fn()
    render(<ElegirQueCambiar bloques={['contacto']} onElegir={onElegir} onTodos={onTodos} />)
    expect(screen.queryByRole('button', { name: 'Condición de pago' })).toBeNull()
    await userEvent.press(screen.getByRole('button', { name: 'Contacto' }))
    await userEvent.press(screen.getByRole('button', { name: 'Todos los datos' }))
    expect(onElegir).toHaveBeenCalledWith('contacto')
    expect(onTodos).toHaveBeenCalled()
  })

  it('el aviso nombra el dato y la hoja donde se corrige', () => {
    expect(faltaCorregir('el CUIT', 'fiscales')).toBe('Falta corregir el CUIT en «Datos fiscales».')
    expect(faltaCorregir('el nombre del local', null)).toBe('Falta corregir el nombre del local en «Todos los datos».')
  })
})
