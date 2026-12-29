import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { formatImporte } from '@/core/ui/fw'
import { maxFontScale, themeColors, typeScale, useThemeStore, radii } from '@/libs/theme'
import { ProductoCatalogoCard } from '../components/ProductoCatalogoCard'
import { cajaDe6, producto } from '../__testing__/producto'

const noop = () => {}
type Props = Partial<React.ComponentProps<typeof ProductoCatalogoCard>>
const fila = (p = producto(), props: Props = {}) =>
  render(<ProductoCatalogoCard producto={p} cantidad={0} verCantidades={false} onAbrirOferta={noop} {...props} />)
const enPedido = (p: ReturnType<typeof producto>, cantidad: number, descuentoPct = 0): Props => ({
  cantidad, linea: { productoId: p.id, producto: p, cantidad, descuentoPct },
})

describe.each(['light', 'dark'] as const)('ProductoCatalogoCard: renglón compacto (%s)', (modo) => {
  const t = themeColors[modo]
  beforeEach(() => useThemeStore.setState({ mode: modo }))
  afterAll(() => useThemeStore.setState({ mode: 'system' }))

  it('con las mismas props no se vuelve a dibujar y hay un solo renglón por producto', () => {
    const p = producto()
    expect(ProductoCatalogoCard).toHaveProperty('$$typeof', Symbol.for('react.memo'))
    const r = fila(p)
    r.rerender(<ProductoCatalogoCard producto={p} cantidad={0} verCantidades={false} onAbrirOferta={noop} />)
    expect(screen.getAllByTestId('producto-p1')).toHaveLength(1)
  })

  it('es un renglón de 84 como mínimo (crece con la fuente), sobre surface, sin tarjeta ni radio, con raya abajo', () => {
    fila()
    const estilo = StyleSheet.flatten(screen.getByTestId('producto-p1').props.style)
    expect(estilo).toMatchObject({ minHeight: 84, backgroundColor: t.surface, borderBottomWidth: 1, borderBottomColor: t.border })
    expect(estilo.height).toBeUndefined()
    expect(estilo.borderRadius).toBeUndefined()
  })

  it('marca y código propio en una línea, el nombre aparte hasta 2 renglones, sin chip de código', () => {
    fila(producto({ marca: 'Saphirus', nombre: 'Aerosol aromatizador 185 ml', codigoPropio: 'SAP-1042' }))
    expect(screen.getByText('Saphirus · SAP-1042').props.numberOfLines).toBe(1)
    expect(screen.getByText('Aerosol aromatizador 185 ml').props.numberOfLines).toBe(2)
    expect(screen.queryByLabelText('Código SAP-1042')).toBeNull()
  })

  it('sin marca muestra solo el código; sin los dos, solo el nombre', () => {
    const r = fila(producto({ marca: null, codigoPropio: 'SAP-1' }))
    expect(screen.getByText('SAP-1')).toBeTruthy()
    r.unmount()
    fila(producto({ marca: null, codigoPropio: null }))
    expect(screen.queryByText(/·/)).toBeNull()
  })

  it('foto de 56 con la miniatura; sin foto, el ícono de producto', () => {
    const r = fila(producto({ imageUrl: 'https://img.test/a.png' }))
    const foto = screen.UNSAFE_getByType(require('expo-image').Image)
    expect(foto.props.source).toEqual({ uri: 'https://img.test/a.png' })
    expect(foto.props.style).toMatchObject({ width: 56, height: 56 })
    r.unmount()
    fila(producto({ imageUrl: null }))
    expect(screen.UNSAFE_queryByType(require('expo-image').Image)).toBeNull()
  })

  it('normal: stock con texto, presentación, precio con "por unidad" y "+" cuadrado redondeado de 36', () => {
    const p = cajaDe6({ disponible: 10, puedeVenderse: true, precioVenta: 100 })
    fila(p)
    expect(screen.getByText('Hay stock')).toBeTruthy()
    expect(screen.getByText('Bulto x 6 u')).toBeTruthy()
    expect(screen.getByText('$ 100,00')).toBeTruthy()
    expect(screen.getByText('por unidad')).toBeTruthy()
    expect(StyleSheet.flatten(screen.getByTestId('fila-mas-p6').props.style)).toMatchObject({ width: 48, height: 48, backgroundColor: t.surfaceAlt, borderRadius: radii.pastilla })
  })

  it('como la maqueta: precio, "por unidad" y el "+" apilados en una sola columna a la derecha, así el nombre tiene lugar', () => {
    fila(cajaDe6({ precioVenta: 100 }))
    const columna = screen.getByTestId('fila-derecha-p6')
    expect(StyleSheet.flatten(columna.props.style)).toMatchObject({ flexShrink: 0, alignItems: 'flex-end' })
    expect(StyleSheet.flatten(columna.props.style).flexDirection).toBeUndefined()
    expect(within(columna).getByText('$ 100,00')).toBeTruthy()
    expect(within(columna).getByText('por unidad')).toBeTruthy()
    expect(within(columna).getByTestId('fila-mas-p6')).toBeTruthy()
  })

  it('nombre y precio usan un solo token de 14/800 y el precio es de cifras tabulares', () => {
    fila(producto({ precioVenta: 100 }))
    expect(screen.getByText('$ 100,00')).toHaveStyle({ fontSize: typeScale.filaCompacta.fontSize, fontVariant: ['tabular-nums'] })
    expect(screen.getByText('Pala c/Cabo Fija LP')).toHaveStyle({ fontSize: typeScale.filaCompacta.fontSize })
  })

  it('se vende por bulto: el renglón muestra el precio por unidad; el del bulto se ve en la pantalla de cantidad', () => {
    fila(cajaDe6({ precioVenta: 100, ventaMinimaUnidades: 6, fraccionMinimaVenta: 'Bulto', bultoContenido: 6 }))
    expect(screen.getByText('$ 100,00')).toBeTruthy()
    expect(screen.getByText('por unidad')).toBeTruthy()
    expect(screen.queryByText(/por bulto/)).toBeNull()
  })

  it('con oferta: chip "Oferta" con texto y el precio de la oferta, en lugar de "por unidad"', () => {
    fila(producto({ precioVenta: 100, precioConOferta: 90 }))
    expect(screen.getByText('Oferta')).toBeTruthy()
    expect(screen.getByText('$ 90,00')).toBeTruthy()
    expect(screen.queryByText('por unidad')).toBeNull()
  })

  it('el stock sale de `disponible` (no de `real`) y dice "ahora" solo en vivo, para quien ve cantidades', () => {
    const r = fila(cajaDe6({ disponible: 30, real: 999 }), { verCantidades: true, enVivo: true })
    expect(screen.getByText('Quedan 5 bultos · ahora')).toBeTruthy()
    r.unmount()
    fila(producto({ disponible: 1 }), { verCantidades: true, enVivo: false })
    expect(screen.getByText('Quedan 1 u')).toBeTruthy()
  })

  it('quien no ve cantidades solo lee "Hay stock", sin números', () => {
    fila(producto({ disponible: 0, puedeVenderse: true }))
    expect(screen.getByText('Hay stock')).toBeTruthy()
    expect(screen.queryByText(/Quedan/)).toBeNull()
  })

  it('"Poco stock" para quien ve cantidades: punto de advertencia y texto de cantidad', () => {
    fila(producto({ disponible: 2, stockMinimo: 5 }), { verCantidades: true })
    expect(screen.getByText('Quedan 2 u')).toBeTruthy()
    expect(screen.getByTestId('stock-punto-p1')).toHaveStyle({ backgroundColor: t.warning })
  })

  it('con justo el mínimo no es poco stock: es poco recién por debajo', () => {
    fila(producto({ disponible: 5, stockMinimo: 5 }), { verCantidades: true })
    expect(screen.getByText('Quedan 5 u')).toBeTruthy()
    expect(screen.getByTestId('stock-punto-p1')).toHaveStyle({ backgroundColor: t.success })
  })

  it('stock y presentación son un solo texto que ocupa el ancho: sueltos, Android los mide justos y "Sin stock" se leía "Sin"', () => {
    fila(producto({ id: 'p9', disponible: 0, puedeVenderse: false }))
    const linea = screen.getByTestId('fila-stock-p9')
    expect(linea).toHaveStyle({ flex: 1 })
    expect(within(linea).getByText('Sin stock')).toBeTruthy()
    expect(linea).toHaveTextContent(/^Sin stock\s+\S/)
  })

  it('sin stock: "Sin stock" en rojo con texto (el color nunca va solo) y se puede pedir igual', async () => {
    const onAbrirOferta = jest.fn()
    fila(producto({ disponible: 0, puedeVenderse: false }), { onAbrirOferta })
    expect(screen.getByText('Sin stock')).toHaveStyle({ color: t.danger })
    expect(screen.getByTestId('stock-punto-p1')).toHaveStyle({ backgroundColor: t.dangerFill })
    expect(screen.getByTestId('fila-mas-p1')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Añadir Pala c/Cabo Fija LP' }))
    expect(onAbrirOferta).toHaveBeenCalledTimes(1)
  })

  it('tocar el renglón o el "+" abre la misma pantalla de cantidad, con el mismo producto', async () => {
    const onAbrirOferta = jest.fn()
    const p = cajaDe6()
    fila(p, { onAbrirOferta })
    await userEvent.press(screen.getByRole('button', { name: `Añadir ${p.nombre}` }))
    await userEvent.press(screen.getByTestId('fila-mas-p6'))
    expect(onAbrirOferta).toHaveBeenCalledTimes(2)
    expect(onAbrirOferta).toHaveBeenNthCalledWith(1, p)
    expect(onAbrirOferta).toHaveBeenNthCalledWith(2, p)
  })

  it('el renglón es un Pressable de estilo fijo con ripple, y dice precio y stock como valor accesible', () => {
    fila(producto({ precioVenta: 100 }))
    const r = screen.getByTestId('producto-p1')
    expect(typeof r.props.style).not.toBe('function')
    expect(r.props.accessibilityValue.text).toContain(formatImporte(100))
    expect(r.props.accessibilityValue.text).toContain('Hay stock')
  })

  it('con la fuente grande el renglón crece y el precio nunca se corta ni se achica sin tope', () => {
    fila(producto({ precioVenta: 1234567.5 }))
    const precio = screen.getByText(formatImporte(1234567.5))
    expect(precio.props.numberOfLines).toBeUndefined()
    expect(precio.props.maxFontSizeMultiplier).toBe(maxFontScale)
    expect(StyleSheet.flatten(screen.getByTestId('producto-p1').props.style).height).toBeUndefined()
  })

  describe('ya está en el pedido', () => {
    it('la pastilla con la cantidad, en el verde de los botones, reemplaza al "+", y la línea dice sus unidades', async () => {
      const onAbrirOferta = jest.fn()
      const p = cajaDe6()
      fila(p, { ...enPedido(p, 12), onAbrirOferta })
      expect(screen.getByText('2 bultos')).toBeTruthy()
      expect(screen.queryByTestId('fila-mas-p6')).toBeNull()
      expect(screen.getByTestId('linea-resumen-p6').props.children).toBe('12 unidades')
      expect(StyleSheet.flatten(screen.getByTestId('fila-cantidad-p6').props.style)).toMatchObject({ backgroundColor: t.primaryBg, height: 48, minWidth: 48, borderRadius: radii.pastilla })
      expect(StyleSheet.flatten(screen.getByText('2 bultos').props.style).color).toBe(t.primaryFg)
      await userEvent.press(screen.getByRole('button', { name: `Editar ${p.nombre}` }))
      expect(onAbrirOferta).toHaveBeenCalledWith(p)
    })

    it('una sola unidad dice "1 unidad"', () => {
      const p = producto()
      fila(p, enPedido(p, 1))
      expect(screen.getByTestId('linea-resumen-p1').props.children).toBe('1 unidad')
    })

    it('ya no hay "−", "+", selector ni descuento en el renglón: eso se hace en la pantalla de cantidad', () => {
      const p = cajaDe6()
      fila(p, enPedido(p, 12, 10))
      expect(screen.queryByRole('button', { name: /^Sumar / })).toBeNull()
      expect(screen.queryByRole('button', { name: /^Restar / })).toBeNull()
      expect(screen.queryByText(/Descuento/)).toBeNull()
      expect(screen.queryByText(/Llevó/)).toBeNull()
    })
  })

  describe('con fragancias', () => {
    const padre = (extra: Record<string, unknown> = {}, props: Props = {}) =>
      fila(producto({ id: 'pf', esPadreDeVariantes: true, puedeVenderse: false, disponible: 0, ...extra }), props)

    it('muestra "Por fragancia" y una flecha en lugar del "+", sin stock propio', () => {
      padre()
      expect(screen.getByText('Por fragancia')).toHaveStyle({ color: t.textSecondary })
      expect(screen.getByTestId('elegir-fragancias-pf')).toBeTruthy()
      expect(screen.queryByTestId('fila-mas-pf')).toBeNull()
      expect(screen.queryByTestId('stock-punto-pf')).toBeNull()
      expect(screen.queryByText(/Sin stock|Hay stock/)).toBeNull()
    })

    it('muestra el precio, "por unidad" y la presentación, como la maqueta', () => {
      padre({ precioVenta: 2450, bultoContenido: 12 })
      expect(screen.getByText(formatImporte(2450))).toBeTruthy()
      expect(screen.getByText('por unidad')).toBeTruthy()
      expect(screen.getByText('Bulto x 12 u')).toBeTruthy()
    })

    it('sin precio propio no muestra "$ 0,00"', () => {
      padre({ precioVenta: 0 })
      expect(screen.queryByText(formatImporte(0))).toBeNull()
      expect(screen.getByTestId('producto-pf').props.accessibilityValue.text).toBe('Por fragancia')
    })

    it('tocar el renglón o la flecha abre las fragancias, no la pantalla de cantidad', async () => {
      const onElegirFragancias = jest.fn()
      const onAbrirOferta = jest.fn()
      padre({}, { onElegirFragancias, onAbrirOferta })
      await userEvent.press(screen.getByRole('button', { name: 'Elegir fragancias' }))
      await userEvent.press(screen.getByTestId('elegir-fragancias-pf'))
      expect(onElegirFragancias).toHaveBeenCalledTimes(2)
      expect(onElegirFragancias).toHaveBeenCalledWith('pf')
      expect(onAbrirOferta).not.toHaveBeenCalled()
    })

    it('con fragancias en el pedido, la pastilla lima dice cuánto lleva', () => {
      padre({}, { cantidad: 6 })
      expect(screen.getByTestId('fila-cantidad-pf')).toBeTruthy()
    })
  })
})
