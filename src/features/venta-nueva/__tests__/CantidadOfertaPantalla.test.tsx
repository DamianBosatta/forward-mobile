import React from 'react'
import { StyleSheet } from 'react-native'
import { fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { CantidadOfertaPantalla } from '../components/CantidadOfertaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { cajaDe6, producto } from '../__testing__/producto'
import type { CatalogoStockItem } from '@/libs/api-client'
import type { LineaCarrito } from '../lib/carrito'
import type { ConexionStockVivo } from '@/core/realtime/stockEnVivo'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), put: jest.fn(), post: (...a: unknown[]) => mockPost(...a) },
}))

const VER_STOCK = { module: 'CAP_VER_CANTIDADES_STOCK', canRead: true }
const VENDER_SIN_STOCK = { module: 'CAP_VENDER_SIN_STOCK', canRead: true }
const VER_COSTOS = { module: 'CAP_VER_COSTOS', canRead: true }
const conUsuario = (maxDescuentoPorcentaje: number, permissions: object[] = []) =>
  useAuthStore.setState({ user: { roles: ['Vendedor'], permissions, maxDescuentoPorcentaje } as never })

const bulto10 = (over: Partial<CatalogoStockItem> = {}) => producto({ marca: 'Maxi Bag', bultoContenido: 10, disponible: 18, ...over })

function abrir(p: CatalogoStockItem = bulto10(), extra: { linea?: LineaCarrito; enVivo?: boolean; conexion?: ConexionStockVivo; yaReservada?: number } = {}) {
  const onListo = jest.fn()
  const onClose = jest.fn()
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={qc}><CantidadOfertaPantalla visible producto={p} linea={extra.linea} enVivo={extra.enVivo} conexion={extra.conexion} yaReservada={extra.yaReservada} onClose={onClose} onListo={onListo} /></QueryClientProvider>)
  return { onListo, onClose }
}
const escribir = (campo: string, texto: string) => fireEvent.changeText(screen.getByLabelText(campo), texto)
const valorCampo = (campo: string) => screen.getByLabelText(campo).props.value
const listo = () => screen.getByRole('button', { name: 'Listo, seguir cargando' })

beforeEach(() => {
  conUsuario(15, [VER_STOCK])
  useCarritoVenta.setState({ lineas: [] })
})

describe('Cantidad y oferta: producto y cabecera', () => {
  it('muestra marca · código, nombre y la presentación con el precio de lista', () => {
    abrir()
    expect(screen.getByText('Maxi Bag · PRO11923')).toBeTruthy()
    expect(screen.getByText('Pala c/Cabo Fija LP')).toBeTruthy()
    expect(screen.getByText('Bulto x 10 u · lista $ 2.496,00')).toBeTruthy()
    expect(screen.getByText('$ 24.960,00 por bulto')).toBeTruthy()
    expect(screen.getByText('Cantidad y oferta')).toBeTruthy()
  })

  it('"Volver" cierra sin tocar el carrito', async () => {
    const { onClose } = abrir()
    await userEvent.press(screen.getByRole('button', { name: 'Volver' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(useCarritoVenta.getState().lineas).toEqual([])
  })

  it('en un producto nuevo no hay tacho de quitar', () => {
    abrir()
    expect(screen.queryByRole('button', { name: 'Quitar la línea' })).toBeNull()
  })

  it('en una línea que ya está, el tacho la saca del carrito y cierra', async () => {
    const p = bulto10()
    const linea = { productoId: p.id, producto: p, cantidad: 20, descuentoPct: 0 }
    useCarritoVenta.setState({ lineas: [linea] })
    const { onClose } = abrir(p, { linea })
    await userEvent.press(screen.getByRole('button', { name: 'Quitar la línea' }))
    expect(useCarritoVenta.getState().lineas).toEqual([])
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('Cantidad y oferta: Bultos / Unidades (decisión L4)', () => {
  it('un producto que se vende solo por caja ofrece solo Bultos', () => {
    abrir(cajaDe6({ disponible: 100 }))
    expect(screen.queryByRole('button', { name: 'Unidades' })).toBeNull()
    expect(screen.getByText('6 unidades en total')).toBeTruthy()
  })

  it('Bultos × N se guarda en unidades en el carrito', async () => {
    const { onListo } = abrir()
    await userEvent.press(screen.getByRole('button', { name: 'Bultos' }))
    expect(screen.getByText('10 unidades en total')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Uno más' }))
    await userEvent.press(screen.getByRole('button', { name: 'Uno más' }))
    expect(screen.getByText('30 unidades en total')).toBeTruthy()
    await userEvent.press(listo())
    expect(useCarritoVenta.getState().lineas).toEqual([expect.objectContaining({ productoId: 'p1', cantidad: 30, descuentoPct: 0 })])
    expect(onListo).toHaveBeenCalledTimes(1)
  })

  it('en Unidades se puede pedir de a una y volver a Bultos redondea al bulto cerrado', async () => {
    abrir()
    await userEvent.press(screen.getByRole('button', { name: 'Uno más' }))
    expect(screen.getByText('2 unidades en total')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Bultos' }))
    expect(screen.getByText('10 unidades en total')).toBeTruthy()
  })

  it('no baja de lo mínimo: para sacar la línea está el tacho', async () => {
    abrir(cajaDe6({ disponible: 100 }))
    await userEvent.press(screen.getByRole('button', { name: 'Uno menos' }))
    expect(screen.getByText('6 unidades en total')).toBeTruthy()
  })

  it('la cantidad tipeada tiene tope de dígitos (como el teclado): no acepta 123456', () => {
    abrir()
    escribir('Cantidad', '123456')
    expect(valorCampo('Cantidad')).toBe('1234')
  })

  it('se puede tipear la cantidad', () => {
    abrir()
    escribir('Cantidad', '25')
    expect(screen.getByText('25 unidades en total')).toBeTruthy()
  })
})

describe('Cantidad y oferta: stock en vivo y más de lo disponible (S6, S7)', () => {
  it('muestra Disponible, Te quedan y el indicador En vivo', async () => {
    abrir(bulto10({ disponible: 18 }), { enVivo: true })
    await userEvent.press(screen.getByRole('button', { name: 'Bultos' }))
    expect(screen.getByLabelText('Disponible: 18')).toBeTruthy()
    expect(screen.getByLabelText('Te quedan: 8')).toBeTruthy()
    expect(screen.getByText('En vivo')).toBeTruthy()
  })

  it('sin conexión en vivo lo dice', () => {
    abrir(bulto10(), { enVivo: false })
    expect(screen.getByText('Sin conexión')).toBeTruthy()
  })

  it('con la conexión "conectando" dice "Conectando…" con un indicador de carga y lo lee en su etiqueta', () => {
    abrir(bulto10(), { conexion: 'conectando' })
    expect(screen.getByText('Conectando…')).toBeTruthy()
    expect(screen.getByTestId('conexion-cargando')).toBeTruthy()
    expect(screen.getByLabelText('Conectando')).toBeTruthy()
    expect(screen.queryByText('Sin conexión')).toBeNull()
  })

  it('con la conexión "enVivo" dice "En vivo" y con "sinConexion", "Sin conexión", sin indicador de carga', () => {
    abrir(bulto10(), { conexion: 'enVivo' })
    expect(screen.getByText('En vivo')).toBeTruthy()
    expect(screen.queryByTestId('conexion-cargando')).toBeNull()
  })

  it('con la conexión "sinConexion" dice "Sin conexión"', () => {
    abrir(bulto10(), { conexion: 'sinConexion' })
    expect(screen.getByText('Sin conexión')).toBeTruthy()
    expect(screen.queryByTestId('conexion-cargando')).toBeNull()
  })

  it('el indicador de conexión puede achicarse o partirse en la tarjeta (no se desborda)', () => {
    abrir(bulto10(), { conexion: 'conectando' })
    const estilo = StyleSheet.flatten(screen.getByTestId('conexion-estado').props.style)
    expect(estilo.flexShrink).toBe(1)
    expect(StyleSheet.flatten(screen.getByText('Conectando…').props.style).flexShrink).toBe(1)
  })

  it('la fila de cantidad parte en dos líneas si no entra: el contador crece y pide su ancho (152)', () => {
    abrir(bulto10({ bultoContenido: 10 }))
    const fila = StyleSheet.flatten(screen.getByTestId('cantidad-fila').props.style)
    const contador = StyleSheet.flatten(screen.getByTestId('cantidad-contador').props.style)
    expect(fila.flexWrap).toBe('wrap')
    expect(contador.flexGrow).toBe(1)
    expect(contador.flexBasis).toBe(152)
    expect(contador.minWidth).toBe(152)
  })

  it('con una sola presentación la fila muestra la etiqueta fija y el contador', () => {
    abrir(producto({ marca: 'X', disponible: 18 }))
    expect(screen.getByText('Unidades')).toBeTruthy()
    expect(screen.getByTestId('cantidad-contador')).toBeTruthy()
  })

  it('si pide más de lo disponible avisa que va a autorización, "Te quedan" es negativo y no bloquea', async () => {
    abrir(bulto10({ disponible: 5 }))
    await userEvent.press(screen.getByRole('button', { name: 'Bultos' }))
    expect(screen.getByText('Pediste más de lo disponible: la venta va a autorización')).toBeTruthy()
    expect(screen.getByLabelText('Te quedan: -5')).toBeTruthy()
    expect(listo()).toBeEnabled()
  })

  it('editando, lo que la venta ya tenía se suma al disponible: no avisa de más y "Te quedan" cuenta con eso (S9)', async () => {
    // Disponible 5 sin las 10 que esta venta ya tenía; pide 1 bulto (10 u): alcanza.
    abrir(bulto10({ disponible: 5 }), { yaReservada: 10 })
    await userEvent.press(screen.getByRole('button', { name: 'Bultos' }))
    expect(screen.queryByText(/Pediste más de lo disponible/)).toBeNull()
    expect(screen.getByLabelText('Disponible: 15')).toBeTruthy()
    expect(screen.getByLabelText('Te quedan: 5')).toBeTruthy()
  })

  it('editando, si pide más que disponible + lo que ya tenía, sigue avisando', async () => {
    abrir(bulto10({ disponible: 5 }), { yaReservada: 10 })
    await userEvent.press(screen.getByRole('button', { name: 'Bultos' }))
    await userEvent.press(screen.getByRole('button', { name: 'Uno más' }))
    expect(screen.getByText('Pediste más de lo disponible: la venta va a autorización')).toBeTruthy()
  })

  it('con CAP_VENDER_SIN_STOCK pedir de más no manda la venta a autorización', async () => {
    conUsuario(15, [VER_STOCK, VENDER_SIN_STOCK])
    abrir(bulto10({ disponible: 5 }))
    await userEvent.press(screen.getByRole('button', { name: 'Bultos' }))
    expect(screen.queryByText(/va a autorización/)).toBeNull()
    expect(screen.getByLabelText('Te quedan: -5')).toBeTruthy()
    expect(listo()).toBeEnabled()
  })

  it('sin CAP_VENDER_SIN_STOCK sigue avisando que va a autorización', async () => {
    conUsuario(15, [VER_STOCK])
    abrir(bulto10({ disponible: 5 }))
    await userEvent.press(screen.getByRole('button', { name: 'Bultos' }))
    expect(screen.getByText('Pediste más de lo disponible: la venta va a autorización')).toBeTruthy()
  })

  it('sin pedir de más no hay advertencia', () => {
    abrir(bulto10({ disponible: 18 }))
    expect(screen.queryByText(/Pediste más de lo disponible/)).toBeNull()
  })

  it('quien no ve cantidades de stock no ve números ni advertencia por números (el servidor manda disponible 0)', async () => {
    conUsuario(15, [])
    abrir(bulto10({ disponible: 0, puedeVenderse: true }))
    await userEvent.press(screen.getByRole('button', { name: 'Bultos' }))
    expect(screen.getByText('Hay stock')).toBeTruthy()
    expect(screen.queryByText('Disponible')).toBeNull()
    expect(screen.queryByText('Te quedan')).toBeNull()
    expect(screen.queryByText(/Pediste más de lo disponible/)).toBeNull()
  })

  it('quien no ve cantidades y el producto no se puede vender avisa que va a autorización', () => {
    conUsuario(15, [])
    abrir(bulto10({ disponible: 0, puedeVenderse: false }))
    expect(screen.getByText('Sin stock')).toBeTruthy()
    expect(screen.getByText('Pediste más de lo disponible: la venta va a autorización')).toBeTruthy()
  })
})

describe('Cantidad y oferta: descuento y precio con descuento', () => {
  it('el descuento % calcula el precio con descuento', () => {
    abrir()
    escribir('Descuento (%)', '10')
    expect(valorCampo('Precio con descuento ($)')).toBe('2246,4')
  })

  it('el precio con descuento calcula el descuento %', () => {
    abrir()
    escribir('Precio con descuento ($)', '2246,4')
    expect(valorCampo('Descuento (%)')).toBe('10')
  })

  it('un chip fija el descuento y el subtotal sale de unidades × precio con descuento', async () => {
    abrir()
    await userEvent.press(screen.getByRole('button', { name: 'Bultos' }))
    await userEvent.press(screen.getByRole('button', { name: '10 %' }))
    expect(valorCampo('Precio con descuento ($)')).toBe('2246,4')
    expect(screen.getByTestId('oferta-subtotal')).toHaveTextContent('$ 22.464,00')
  })

  it('los chips son 5, 10, 15 y 20, sin 0 %, y el que pasa el tope avisa que queda por autorizar', async () => {
    conUsuario(10, [VER_STOCK])
    abrir()
    for (const name of ['5 %', '10 %', '15 %', '20 %']) expect(screen.getByRole('button', { name })).not.toBeSelected()
    expect(screen.queryByRole('button', { name: '0 %' })).toBeNull()
    await userEvent.press(screen.getByRole('button', { name: '20 %' }))
    expect(screen.getByText('Tu tope de descuento es 10 %. Con 20 % la venta va a necesitar autorización.')).toBeTruthy()
    expect(listo()).toBeEnabled()
  })

  it('tocar de nuevo el chip elegido saca el descuento', async () => {
    abrir()
    await userEvent.press(screen.getByRole('button', { name: '10 %' }))
    expect(screen.getByRole('button', { name: '10 %' })).toBeSelected()
    await userEvent.press(screen.getByRole('button', { name: '10 %' }))
    expect(screen.getByRole('button', { name: '10 %' })).not.toBeSelected()
    expect(valorCampo('Descuento (%)')).toBe('0')
    expect(valorCampo('Precio con descuento ($)')).toBe('2496')
  })

  it('pasarse del tope no bloquea: avisa que queda por autorizar', () => {
    conUsuario(10, [VER_STOCK])
    abrir()
    escribir('Descuento (%)', '12')
    expect(screen.getByText('Tu tope de descuento es 10 %. Con 12 % la venta va a necesitar autorización.')).toBeTruthy()
    expect(listo()).toBeEnabled()
  })

  it('un descuento mal escrito bloquea el Listo', () => {
    abrir()
    escribir('Descuento (%)', '150')
    expect(listo()).toBeDisabled()
  })

  it('Listo guarda el descuento en el carrito', async () => {
    abrir()
    await userEvent.press(screen.getByRole('button', { name: '5 %' }))
    await userEvent.press(listo())
    expect(useCarritoVenta.getState().lineas).toEqual([expect.objectContaining({ cantidad: 1, descuentoPct: 5 })])
  })

  it('editar una línea que ya está reemplaza la cantidad y no la duplica', async () => {
    const p = bulto10()
    const linea = { productoId: p.id, producto: p, cantidad: 20, descuentoPct: 5 }
    useCarritoVenta.setState({ lineas: [linea] })
    abrir(p, { linea })
    expect(screen.getByText('20 unidades en total')).toBeTruthy()
    expect(valorCampo('Descuento (%)')).toBe('5')
    await userEvent.press(screen.getByRole('button', { name: 'Uno más' }))
    await userEvent.press(listo())
    expect(useCarritoVenta.getState().lineas).toEqual([expect.objectContaining({ cantidad: 30, descuentoPct: 5 })])
  })
})

describe('Cantidad y oferta: costo solo con CAP_VER_COSTOS', () => {
  it('sin la capacidad no se dibuja el costo', () => {
    abrir(bulto10({ precioCompraBase: 1410 }))
    expect(screen.queryByTestId('oferta-costos')).toBeNull()
  })

  it('con la capacidad se ve el precio de compra', () => {
    conUsuario(15, [VER_STOCK, VER_COSTOS])
    abrir(bulto10({ precioCompraBase: 1410 }))
    expect(screen.getByTestId('oferta-costos')).toHaveTextContent(/\$ 1\.410,00/)
  })
})

describe('Cantidad y oferta: avisar sin mostrar cantidad', () => {
  const AVISO = 'No alcanza el stock, va a pedir autorización'
  beforeEach(() => { mockPost.mockReset() })

  it('sin la capacidad, si el servidor dice que no alcanza avisa sin ninguna cantidad', async () => {
    conUsuario(15, [])
    mockPost.mockResolvedValue([{ productoId: 'p1', disponible: false }])
    abrir(producto({ id: 'p1', disponible: 0, puedeVenderse: true }))
    escribir('Cantidad', '50')
    // La cantidad tipeada se consulta con retardo: primero espera el pedido con el valor final.
    await waitFor(() => expect(mockPost).toHaveBeenLastCalledWith('/api/v1/Stocks/disponibilidad', expect.objectContaining({ items: [{ productoId: 'p1', cantidad: 50 }] })))
    expect(await screen.findByText(AVISO)).toBeTruthy()
    expect(screen.queryByText(/Quedan|Disponible|Te quedan/)).toBeNull()
  })

  it('sin la capacidad, si alcanza no avisa', async () => {
    conUsuario(15, [])
    mockPost.mockResolvedValue([{ productoId: 'p1', disponible: true }])
    abrir(producto({ id: 'p1', disponible: 0, puedeVenderse: true }))
    escribir('Cantidad', '2')
    await waitFor(() => expect(mockPost).toHaveBeenCalled())
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  it('con la capacidad no consulta al servidor y sigue mostrando sus números', () => {
    abrir(bulto10({ disponible: 5 }))
    expect(mockPost).not.toHaveBeenCalled()
    expect(screen.getByText('Disponible')).toBeTruthy()
  })
})

describe('Cantidad y oferta: nivel con el que abre', () => {
  // Bulto = venta mínima = 10: el mínimo es un bulto cerrado, que antes hacía abrir en Bultos.
  const bultoCerrado = () => bulto10({ ventaMinimaUnidades: 10 })
  const seleccionado = (nombre: string) => screen.getByRole('button', { name: nombre }).props.accessibilityState?.selected

  it('un producto nuevo abre en Unidades aunque tenga bulto', () => {
    abrir(bultoCerrado())
    expect(seleccionado('Unidades')).toBe(true)
    expect(seleccionado('Bultos')).toBe(false)
  })

  it('una línea que ya estaba en bultos conserva Bultos al editarla', () => {
    const p = bultoCerrado()
    abrir(p, { linea: { productoId: p.id, producto: p, cantidad: 20, descuentoPct: 0 } })
    expect(seleccionado('Bultos')).toBe(true)
    expect(seleccionado('Unidades')).toBe(false)
  })

  it('un producto que solo se vende por caja abre en Bultos (no hay Unidades)', () => {
    abrir(cajaDe6({ disponible: 100 }))
    expect(screen.queryByRole('button', { name: 'Unidades' })).toBeNull()
    expect(screen.getByText('6 unidades en total')).toBeTruthy()
  })
})

describe('Cantidad y oferta: "Llevó N la última vez" (pasó de la tarjeta a esta pantalla)', () => {
  const abrirCon = (llevoAntes?: number) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><CantidadOfertaPantalla visible producto={bulto10()} llevoAntes={llevoAntes} onClose={jest.fn()} onListo={jest.fn()} /></QueryClientProvider>)
  }

  it('si la última venta lo tenía, lo dice junto al producto', () => {
    abrirCon(12)
    expect(screen.getByText('Llevó 12 la última vez')).toBeTruthy()
  })

  it('sin último pedido, o con 0, no dice nada', () => {
    abrirCon()
    expect(screen.queryByText(/Llevó/)).toBeNull()
  })
})
