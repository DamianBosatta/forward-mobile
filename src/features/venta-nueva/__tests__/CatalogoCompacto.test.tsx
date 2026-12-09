import React from 'react'
import { fireEvent, render, screen, userEvent } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { CatalogoVenta } from '../components/CatalogoVenta'
import { useCarritoVenta } from '../hooks/useCarritoVenta'

const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('../hooks/useCatalogoVenta', () => ({
  useCatalogoVenta: () => ({ productos: [require('../__testing__/producto').producto({ precioVenta: 1000, real: 37, disponible: 37 })], isLoading: false }),
}))

describe.each(['light', 'dark'] as const)('CatalogoVenta con el teclado de la búsqueda (%s)', (modo) => {
  beforeEach(() => {
    void themeColors[modo]
    mockDims.mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 })
    useCarritoVenta.setState({ lineas: [] })
  })
  const campo = () => screen.getByLabelText('Producto, marca o código')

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

  it('la lista deja pasar el toque con el teclado abierto (un solo toque en "Agregar")', () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
    const lista = screen.UNSAFE_getByType(require('@shopify/flash-list').FlashList)
    expect(lista.props.keyboardShouldPersistTaps).toBe('handled')
  })
})
