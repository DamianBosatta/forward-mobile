import React from 'react'
import { Keyboard } from 'react-native'
import { fireEvent, render, screen, userEvent } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { radii, themeColors, useThemeStore } from '@/libs/theme'
import { CatalogoVenta } from '../components/CatalogoVenta'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { cajaDe } from '@/core/ui/fw/__testing__/tema'

const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('../hooks/useCatalogoVenta', () => ({
  useCatalogoVenta: () => ({ productos: [require('../__testing__/producto').producto({ precioVenta: 1000, real: 37, disponible: 37 })], isLoading: false }),
}))

describe.each(['light', 'dark'] as const)('CatalogoVenta con el teclado de la búsqueda (%s)', (modo) => {
  beforeEach(() => {
    useThemeStore.setState({ mode: modo })
    mockDims.mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 })
    useCarritoVenta.setState({ lineas: [] })
  })
  afterAll(() => useThemeStore.setState({ mode: 'system' }))
  const campo = () => screen.getByLabelText('Producto, marca o código')

  it('el buscador es una pastilla de relleno gris, sin borde', () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
    expect(cajaDe(screen.getByLabelText('Producto, marca o código'))).toMatchObject({ borderRadius: radii.pastilla, backgroundColor: themeColors[modo].surfaceAlt })
    expect(cajaDe(screen.getByLabelText('Producto, marca o código')).borderWidth).toBeUndefined()
  })

  it('avisa cuando el foco entra y sale del buscador', () => {
    const onBuscando = jest.fn()
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} onBuscando={onBuscando} />)
    fireEvent(campo(), 'focus')
    expect(onBuscando).toHaveBeenLastCalledWith(true)
    fireEvent(campo(), 'blur')
    expect(onBuscando).toHaveBeenLastCalledWith(false)
  })

  it('compacto: sin la barra del carrito; al cerrar el teclado vuelve', () => {
    const { rerender } = render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
    expect(screen.getByTestId('carrito-barra')).toBeTruthy()
    rerender(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} compacto />)
    expect(screen.queryByTestId('carrito-barra')).toBeNull()
    rerender(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
    expect(screen.getByTestId('carrito-barra')).toBeTruthy()
  })

  it('compacto: el buscador sigue montado (misma instancia, mismo texto), con su X y el escáner', async () => {
    const { rerender } = render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
    await userEvent.type(campo(), '0411')
    const antes = campo()
    rerender(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} compacto />)
    expect(campo()).toBe(antes)
    expect(campo().props.value).toBe('0411')
    expect(screen.getByLabelText('Limpiar búsqueda')).toBeTruthy()
    expect(screen.getByLabelText('Escanear código de barras')).toBeTruthy()
  })

  it('teclado cerrado: filtros, conteo arriba y cliente de la lista; sin flecha de volver', () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} enVivo />)
    expect(screen.getByRole('button', { name: 'Todos' })).toBeTruthy()
    expect(screen.getByTestId('catalogo-conteo')).toHaveTextContent(/Mostrando 1 de 1/)
    expect(screen.getByTestId('catalogo-conteo')).toHaveTextContent(/Stock en vivo/)
    expect(screen.queryByRole('button', { name: 'Cerrar búsqueda' })).toBeNull()
  })

  it('compacto: queda solo el buscador (flecha, texto, X y escáner); sin filtros, conteo ni conexión', async () => {
    const { rerender } = render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} enVivo />)
    await userEvent.type(campo(), '0411')
    rerender(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} enVivo compacto />)
    expect(screen.queryByRole('button', { name: 'Todos' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Con oferta' })).toBeNull()
    expect(screen.queryByTestId('catalogo-conteo')).toBeNull()
    expect(screen.queryByText('Stock en vivo')).toBeNull()
    expect(screen.queryByTestId('carrito-barra')).toBeNull()
    expect(screen.getByRole('button', { name: 'Cerrar búsqueda' })).toBeTruthy()
    expect(screen.getByLabelText('Limpiar búsqueda')).toBeTruthy()
    expect(screen.getByLabelText('Escanear código de barras')).toBeTruthy()
  })

  it('compacto: el buscador va sobre la barra oscura, bajo la barra de estado, y la flecha mide 48', () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} compacto />)
    expect(screen.getByTestId('catalogo-encabezado')).toHaveStyle({ backgroundColor: themeColors[modo].topBar })
    const flecha = StyleSheet.flatten(screen.getByRole('button', { name: 'Cerrar búsqueda' }).props.style)
    expect(flecha).toMatchObject({ width: 48, height: 48 })
  })

  it('compacto: la flecha cierra el teclado (no sale de la venta)', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {})
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} compacto />)
    await userEvent.press(screen.getByRole('button', { name: 'Cerrar búsqueda' }))
    expect(dismiss).toHaveBeenCalledTimes(1)
    dismiss.mockRestore()
  })

  it('la lista deja pasar el toque con el teclado abierto (un solo toque en "Agregar")', () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
    const lista = screen.UNSAFE_getByType(require('@shopify/flash-list').FlashList)
    expect(lista.props.keyboardShouldPersistTaps).toBe('handled')
  })
})
