import React from 'react'
import { StyleSheet } from 'react-native'
import { RecyclerViewManager } from '@shopify/flash-list/dist/recyclerview/RecyclerViewManager'
import { act, fireEvent, render, screen, userEvent, within } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { CatalogoVenta } from '../components/CatalogoVenta'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { cajaDe6, producto } from '../__testing__/producto'
import { space, themeColors } from '@/libs/theme'

const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
const conAncho = (width: number) => mockDims.mockReturnValue({ width, height: 800, scale: 2, fontScale: 1 })

const mockProductos = [
  producto({ precioVenta: 1000, real: 37, disponible: 37 }),
  cajaDe6({ precioVenta: 500, puedeVenderse: false }),
  producto({ id: 'pf', nombre: 'Saphirus Aerosol', esPadreDeVariantes: true }),
  producto({ id: 'pv', nombre: 'Saphirus Aerosol Lavanda', productoPadreId: 'pf' }),
]
jest.mock('../hooks/useCatalogoVenta', () => ({
  useCatalogoVenta: () => ({ productos: mockProductos, isLoading: false }),
}))

// El escáner real usa la cámara: acá lee los códigos que se le tocan.
jest.mock('@/features/catalogo/components/EscanerCodigo', () => ({
  EscanerCodigo: ({ visible, onLeido }: { visible: boolean; onLeido: (c: string) => void }) => {
    if (!visible) return null
    const { Pressable: P, Text: T } = require('react-native')
    return <>{['7790001112223', '0000'].map((c) => <P key={c} accessibilityRole="button" onPress={() => onLeido(c)}><T>{`Leer ${c}`}</T></P>)}</>
  },
}))

// La vista previa de la línea (servidor) tiene sus propios tests en EditarLineaSheet.test.tsx.
jest.mock('@/libs/api-client/ventas', () => ({
  ...jest.requireActual('@/libs/api-client/ventas'),
  useVistaPreviaLinea: () => ({ data: undefined }),
}))

// La pantalla de oferta tiene sus tests: acá "Listo" se simula agregando el producto al carrito.
const abrirYAgregar = (p: ReturnType<typeof producto>) => useCarritoVenta.getState().agregar(p)

const conUsuario = (roles: string[], permissions: { module: string; canRead: boolean }[] = []) => useAuthStore.setState({ user: { roles, permissions } as never })

beforeEach(() => {
  conAncho(390)
  conUsuario(['Vendedor'])
  useCarritoVenta.setState({ lineas: [] })
})

describe('CatalogoVenta (agregar productos)', () => {
  it('"Añadir" en una caja de 6 abre la oferta; ya cargada, la tarjeta dice cuántos bultos y se vuelve a abrir', async () => {
    const onAbrirOferta = jest.fn()
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={onAbrirOferta} />)
    expect(screen.getByText('Bulto x 6 u')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Añadir Bettanin Pala Rebatible' }))
    expect(onAbrirOferta).toHaveBeenCalledWith(expect.objectContaining({ id: 'p6' }))
    act(() => useCarritoVenta.getState().agregar(mockProductos[1]))
    await userEvent.press(within(screen.getByTestId('producto-p6')).getByText('1 bulto'))
    expect(onAbrirOferta).toHaveBeenCalledTimes(2)
  })

  it('el vendedor ve "Hay stock / Sin stock" y no la cantidad', () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(within(screen.getByTestId('producto-p1')).getByText('Hay stock')).toBeTruthy()
    expect(within(screen.getByTestId('producto-p6')).getByText('Sin stock')).toBeTruthy()
    expect(screen.queryByText(/37/)).toBeNull()
  })

  it('con CAP_VER_CANTIDADES_STOCK ve la cantidad que manda el servidor, aunque el rol sea Vendedor (forward-system #900)', () => {
    conUsuario(['Vendedor'], [{ module: 'CAP_VER_CANTIDADES_STOCK', canRead: true }])
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(within(screen.getByTestId('producto-p1')).getByText('Quedan 37 u')).toBeTruthy()
  })

  it('sin CAP_VER_CANTIDADES_STOCK ve solo "Hay stock", aunque el rol sea Gerencia', () => {
    conUsuario(['Gerencia'])
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(within(screen.getByTestId('producto-p1')).getByText('Hay stock')).toBeTruthy()
    expect(screen.queryByText(/37/)).toBeNull()
  })

  it('el carrito flotante muestra los productos y el total estimado (precio del servidor × cantidad)', async () => {
    const onVerVenta = jest.fn()
    render(<CatalogoVenta onVerVenta={onVerVenta} onAbrirOferta={abrirYAgregar} />)
    await userEvent.press(screen.getByRole('button', { name: 'Añadir Pala c/Cabo Fija LP' }))
    await userEvent.press(screen.getByRole('button', { name: 'Añadir Bettanin Pala Rebatible' }))
    expect(screen.getByText('2 productos · 1 bulto · 1 u')).toBeTruthy()
    expect(screen.getByTestId('carrito-total')).toHaveTextContent('$ 4.000,00')
    await userEvent.press(screen.getByRole('button', { name: /^Ver carrito/ }))
    expect(onVerVenta).toHaveBeenCalled()
  })

  it('V4: la búsqueda y los filtros van sobre el fondo claro de la pantalla, no sobre la barra oscura', () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(screen.getByTestId('catalogo-encabezado')).not.toHaveStyle({ backgroundColor: '#0E1514' })
    expect(within(screen.getByTestId('catalogo-encabezado')).getByLabelText('Producto, marca o código')).toBeTruthy()
    expect(within(screen.getByTestId('catalogo-encabezado')).getByRole('button', { name: 'Hay stock' })).toBeTruthy()
  })

  it('V4: la barra del carrito se ve siempre: sin productos dice 0 y "Ver carrito" no responde', async () => {
    const onVerVenta = jest.fn()
    render(<CatalogoVenta onVerVenta={onVerVenta} onAbrirOferta={abrirYAgregar} />)
    const barra = screen.getByTestId('carrito-barra')
    expect(within(barra).getByText('0 productos')).toBeTruthy()
    expect(within(barra).getByTestId('carrito-total')).toHaveTextContent('$ 0,00')
    const boton = within(barra).getByRole('button', { name: /^Ver carrito/ })
    expect(boton).toBeDisabled()
    await userEvent.press(boton)
    expect(onVerVenta).not.toHaveBeenCalled()
  })

  it('V4: la barra del carrito fija abajo muestra el primer producto, dice cuántos y el total, y sigue a la venta', async () => {
    const onVerVenta = jest.fn()
    render(<CatalogoVenta onVerVenta={onVerVenta} onAbrirOferta={abrirYAgregar} />)
    await userEvent.press(screen.getByRole('button', { name: 'Añadir Pala c/Cabo Fija LP' }))
    const barra = screen.getByTestId('carrito-barra')
    expect(within(barra).getByText('1 producto · 1 u')).toBeTruthy()
    // El resumen y el total en una fila y el botón debajo. "Total estimado" lo dice el lector de pantalla.
    expect(within(barra).getByTestId('carrito-barra-fila')).toHaveStyle({ flexDirection: 'row' })
    expect(within(barra).getByRole('button', { name: 'Ver carrito: 1 producto, total estimado $ 1.000,00' })).toBeTruthy()
    expect(within(barra).getByTestId('carrito-total')).toHaveTextContent('$ 1.000,00')
    expect(within(barra).getByRole('button', { name: /^Ver carrito/ })).toHaveStyle({ backgroundColor: themeColors.light.primaryBg })
    await userEvent.press(within(barra).getByText('Ver carrito'))
    expect(onVerVenta).toHaveBeenCalledTimes(1)
  })

  it('las variantes de una línea no se ofrecen como productos sueltos; el contador no las cuenta', () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(screen.queryByText('Saphirus Aerosol Lavanda')).toBeNull()
    expect(screen.queryByTestId('producto-pv')).toBeNull()
    expect(screen.getByText('Mostrando 3 de 3')).toBeTruthy()
  })

  it('el total del carrito aplica el descuento de la línea', () => {
    useCarritoVenta.setState({ lineas: [{ productoId: 'p1', producto: mockProductos[0], cantidad: 1, descuentoPct: 10 }] })
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
    expect(screen.getByTestId('carrito-total')).toHaveTextContent('$ 900,00')
  })

  it('al girar el equipo cambian las columnas sin perder los productos (la lista no se remonta por columnas)', () => {
    conAncho(600)
    const { rerender } = render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(screen.getByTestId('producto-p1')).toBeTruthy()
    conAncho(1194)
    rerender(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(screen.getByTestId('producto-p1')).toBeTruthy()
    expect(screen.getByTestId('carrito-panel')).toBeTruthy()
  })

  // Sin esto las filas guardan el alto de cuando iban de a dos y quedan franjas vacías entre los productos.
  it('al medir la lista y pasar de dos columnas a una, se olvidan los altos anteriores; si no cambian, no', () => {
    const olvidar = jest.spyOn(RecyclerViewManager.prototype, 'markLayoutManagerDirty')
    conAncho(800)
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    const medir = (width: number) => fireEvent(screen.getByTestId('catalogo-lista'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height: 700 } } })
    medir(800)
    expect(olvidar).not.toHaveBeenCalled()
    medir(560)
    expect(olvidar).toHaveBeenCalledTimes(1)
    medir(558)
    expect(olvidar).toHaveBeenCalledTimes(1)
    olvidar.mockRestore()
  })

  it('tablet horizontal: el carrito queda fijo a la derecha', () => {
    conAncho(1194)
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(screen.getByTestId('carrito-panel')).toBeTruthy()
    expect(screen.getByText('Todavía no agregaste productos.')).toBeTruthy()
  })
})

describe('CatalogoVenta: filtros y escáner (V4)', () => {
  it('the filter chips keep their label on one line, whole', () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    const filtros = within(screen.getByTestId('catalogo-encabezado'))
    for (const label of ['Todos', 'Con oferta', 'Hay stock']) expect(filtros.getByText(label).props.numberOfLines).toBe(1)
  })

  it('"Con oferta" deja los que tienen precio con oferta; "Hay stock", los que se pueden vender', async () => {
    mockProductos.push(producto({ id: 'po', nombre: 'Make Lavajean', precioConOferta: 90 }))
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    await userEvent.press(screen.getByRole('button', { name: 'Con oferta' }))
    expect(screen.getByTestId('producto-po')).toBeTruthy()
    expect(screen.queryByTestId('producto-p1')).toBeNull()
    await userEvent.press(screen.getByRole('button', { name: 'Con oferta' }))
    await userEvent.press(within(screen.getByTestId('catalogo-encabezado')).getByRole('button', { name: 'Hay stock' }))
    expect(screen.queryByTestId('producto-p6')).toBeNull()
    expect(screen.getByTestId('producto-p1')).toBeTruthy()
    mockProductos.pop()
  })

  it('"Del último pedido" solo se ofrece si hay último pedido, y deja lo que llevó', async () => {
    const { unmount } = render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(screen.queryByRole('button', { name: 'Del último pedido' })).toBeNull()
    unmount()
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} llevo={new Map([['p1', 12]])} />)
    // La pista de "Llevó N" pasó a la pantalla de cantidad: el renglón queda de 84.
    expect(screen.queryByText('Llevó 12 la última vez')).toBeNull()
    await userEvent.press(screen.getByRole('button', { name: 'Del último pedido' }))
    expect(screen.getByTestId('producto-p1')).toBeTruthy()
    expect(screen.queryByTestId('producto-p6')).toBeNull()
  })

  it('escanear un código que está en el catálogo suma el producto al carrito', async () => {
    mockProductos[0] = producto({ precioVenta: 1000, real: 37, disponible: 37, codigoBarra: '7790001112223' })
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    await userEvent.press(screen.getByRole('button', { name: 'Escanear código de barras' }))
    await userEvent.press(screen.getByRole('button', { name: 'Leer 7790001112223' }))
    expect(useCarritoVenta.getState().lineas).toHaveLength(1)
    expect(useCarritoVenta.getState().lineas[0].productoId).toBe('p1')
    expect(screen.getByText('Sumaste Pala c/Cabo Fija LP.')).toBeTruthy()
  })

  it('un código que no está en el catálogo se deja en la búsqueda y lo dice', async () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    await userEvent.press(screen.getByRole('button', { name: 'Escanear código de barras' }))
    await userEvent.press(screen.getByRole('button', { name: 'Leer 0000' }))
    expect(useCarritoVenta.getState().lineas).toEqual([])
    expect(screen.getByText(/No encontramos ese código/)).toBeTruthy()
    expect(screen.getByLabelText('Producto, marca o código').props.value).toBe('0000')
  })

  it('"Escanear en la góndola" abre el escáner al entrar', () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} escanearAlAbrir />)
    expect(screen.getByRole('button', { name: 'Leer 7790001112223' })).toBeTruthy()
  })
})

describe('CatalogoVenta (propuesta T3)', () => {
  it('la barra del carrito dice productos y bultos: una caja de 6 cargada a 12 son 2 bultos', () => {
    useCarritoVenta.setState({ lineas: [{ productoId: 'p6', producto: mockProductos[1], cantidad: 12, descuentoPct: 0 }] })
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={jest.fn()} />)
    expect(within(screen.getByTestId('carrito-barra')).getByText('1 producto · 2 bultos')).toBeTruthy()
  })

  it('el conteo de arriba dice cuántos muestra de cuántos tiene el catálogo, y el filtro lo achica', async () => {
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(screen.getByText('Mostrando 3 de 3')).toBeTruthy()
    await userEvent.press(within(screen.getByTestId('catalogo-encabezado')).getByRole('button', { name: 'Hay stock' }))
    expect(screen.getByText('Mostrando 2 de 3')).toBeTruthy()
  })

  it('con la señal en vivo muestra el chip "Stock en vivo"; sin conexión, "Sin conexión"; sin señal, nada', () => {
    const r = render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} enVivo />)
    expect(screen.getByText('Stock en vivo')).toBeTruthy()
    r.rerender(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} enVivo={false} />)
    expect(screen.getByText('Sin conexión')).toBeTruthy()
    r.rerender(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} />)
    expect(screen.queryByText('Stock en vivo')).toBeNull()
  })

  it('con la conexión "conectando" el chip dice "Conectando…" con indicador; "enVivo", "Stock en vivo"; "sinConexion", "Sin conexión"', () => {
    const r = render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} conexion="conectando" />)
    expect(screen.getByText('Conectando…')).toBeTruthy()
    expect(screen.getByTestId('conexion-cargando')).toBeTruthy()
    expect(screen.queryByText('Sin conexión')).toBeNull()
    r.rerender(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} conexion="enVivo" />)
    expect(screen.getByText('Stock en vivo')).toBeTruthy()
    expect(screen.queryByTestId('conexion-cargando')).toBeNull()
    r.rerender(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} conexion="sinConexion" />)
    expect(screen.getByText('Sin conexión')).toBeTruthy()
  })

  it('con onAbrirOferta, Agregar la abre con el producto y no toca el carrito', async () => {
    const onAbrirOferta = jest.fn()
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={onAbrirOferta} />)
    await userEvent.press(screen.getByRole('button', { name: 'Añadir Bettanin Pala Rebatible' }))
    expect(onAbrirOferta).toHaveBeenCalledWith(expect.objectContaining({ id: 'p6' }))
    expect(useCarritoVenta.getState().lineas).toHaveLength(0)
  })
})

// A 360 dp three chips fill the row: the cue that there are more is the fade over the right edge (Android).
describe.each([360, 800])('CatalogoVenta, fila de filtros a %i dp', (ancho) => {
  const pintar = () => {
    conAncho(ancho)
    render(<CatalogoVenta onVerVenta={jest.fn()} onAbrirOferta={abrirYAgregar} llevo={new Map([['p1', 1]])} />)
    return screen.getByTestId('catalogo-filtros')
  }

  if (ancho < 600) {
    it('llega hasta el borde derecho y se desvanece solo de ese lado, sin tapar el último chip al final', () => {
      const fila = pintar()
      expect(fila.props.fadingEdgeLength).toEqual({ start: 0, end: space[8] })
      expect(fila).toHaveStyle({ marginRight: -space[3] })
      expect(StyleSheet.flatten(fila.props.contentContainerStyle).paddingRight).toBeGreaterThanOrEqual(space[8])
    })
  } else {
    it('en tablet la fila queda como estaba: sin desvanecido ni sangrado', () => {
      const fila = pintar()
      expect(fila.props.fadingEdgeLength).toBeUndefined()
      expect(StyleSheet.flatten(fila.props.style)).toEqual({ flexGrow: 0 })
      expect(StyleSheet.flatten(fila.props.contentContainerStyle)).toEqual({ gap: space[2] })
    })
  }

  it('tiene los cuatro filtros y "Hay stock" filtra', async () => {
    const fila = pintar()
    for (const nombre of ['Todos', 'Del último pedido', 'Con oferta', 'Hay stock']) {
      expect(within(fila).getByRole('button', { name: nombre })).toBeTruthy()
    }
    const antes = screen.getByText(/^Mostrando/).props.children
    await userEvent.press(within(fila).getByRole('button', { name: 'Hay stock' }))
    expect(within(fila).getByRole('button', { name: 'Hay stock' })).toBeSelected()
    expect(screen.getByText(/^Mostrando/).props.children).not.toBe(antes)
  })
})
