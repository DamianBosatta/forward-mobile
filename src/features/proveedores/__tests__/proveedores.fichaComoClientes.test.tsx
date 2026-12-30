import React from 'react'
import { ActivityIndicator, Linking, StyleSheet } from 'react-native'
import { screen, userEvent, within } from '@testing-library/react-native'
import { FichaProveedor } from '../components/FichaProveedor'
import { api } from '@/core/api/client'
import { themeColors } from '@/libs/theme'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../../clientes/__testing__/ayuda'

const mockPush = jest.fn()
let mockInsetInferior = 0
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: mockInsetInferior }) }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))

/** S9: la ficha del proveedor con el mismo estilo que la ficha del cliente (propuesta "Clientes como venta", frames 5 a 12). */
const get = api.get as jest.Mock
const estilo = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>
const detalle = (extra = {}) => ({
  ...clienteDeLista({ id: 'p1', razonSocial: 'Insumos del Sur SA', cuit: '30-70999888-5', tipo: 'Proveedor', direccion: 'Ruta 2 km 40', nombreFantasia: null, nombreContacto: null, saldoAmount: 710430 }),
  condicionesDeCompraFaltantes: [],
  condicionPago: { tipo: 'DiasDesdeFactura', dias: 30 },
  ...extra,
})
const compra = { id: 'k1', numero: 1783, proveedorId: 'p1', razonSocialProveedor: 'Insumos del Sur SA', fecha: '2026-10-15T12:00:00Z', estado: 'Pendiente', totalAmount: 1117500, itemsCount: 3, eliminada: false }

function servidor(socio: object, compras: object[] = [compra]) {
  get.mockImplementation(async (url: string) => {
    if (url.startsWith('/api/v1/Compras')) return pagina(compras, compras.length)
    return socio
  })
}

const PERMISOS = [{ module: 'MOD_PROVEEDORES', canRead: true, canUpdate: true }, { module: 'MOD_CC', canRead: true }]

beforeEach(() => {
  jest.clearAllMocks()
  mockInsetInferior = 0
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  conPermisos(PERMISOS)
  servidor(detalle())
})

describe('hero de saldo (frame 5)', () => {
  it('lo que se le debe va en la tarjeta neutra sin borde de la ficha del proveedor, con su etiqueta', async () => {
    renderConQuery(<FichaProveedor id="p1" />)

    const hero = await screen.findByTestId('hero-saldo')
    expect(estilo(hero)).toMatchObject({ backgroundColor: themeColors.light.surface })
    expect(estilo(hero).borderWidth ?? 0).toBe(0)
    expect(within(hero).getByLabelText('Le debo $ 710.430,00')).toBeTruthy()
    expect(within(hero).getByText('Le debo')).toBeTruthy()
    expect(within(hero).queryByText('Saldo')).toBeNull()
  })

  it('sin saldo visible no hay hero', async () => {
    servidor(detalle({ puedeVerSaldo: false }))
    renderConQuery(<FichaProveedor id="p1" />)

    await screen.findByRole('header', { name: 'Insumos del Sur SA' })
    expect(screen.queryByTestId('hero-saldo')).toBeNull()
  })
})

describe.each(TEMAS)('acciones de la ficha: la acción secundaria de la app (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  afterEach(() => conTema('light'))

  it('Llamar, WhatsApp y Cómo llegar van con relleno gris y sin borde', async () => {
    renderConQuery(<FichaProveedor id="p1" />)

    for (const accion of ['Llamar', 'WhatsApp', 'Cómo llegar']) {
      const caja = estilo(await screen.findByRole('button', { name: accion }))
      expect(caja.backgroundColor).toBe(themeColors[tema].surfaceAlt)
      expect(caja.borderWidth ?? 0).toBe(0)
    }
  })
})

describe('solapas (frames 5 a 7)', () => {
  it('Compras: las compras recientes son filas de una tarjeta, con flecha', async () => {
    renderConQuery(<FichaProveedor id="p1" />)
    await userEvent.press(await screen.findByRole('radio', { name: 'Compras' }))

    const fila = await screen.findByRole('button', { name: /1783/ })
    expect(within(fila).getAllByTestId('compra-chevron').length).toBeGreaterThan(0)
    // MC-6: el número sale de numeroDeCompra (C-01783) y el día es dd/mm/aaaa de Argentina, como en la lista de compras.
    const lista = within(screen.getByTestId('lista-compras-recientes'))
    expect(lista.getByText('Compra C-01783')).toBeTruthy()
    expect(lista.getByText('15/10/2026')).toBeTruthy()
  })

  it('Datos: plazo de pago y horarios de entrega en su bloque', async () => {
    renderConQuery(<FichaProveedor id="p1" />)
    await screen.findByTestId('hero-saldo')
    expect(screen.queryByText('Plazo')).toBeNull()

    await userEvent.press(screen.getByRole('radio', { name: 'Datos' }))
    expect(screen.getByRole('header', { name: 'Condición de pago' })).toBeTruthy()
    expect(screen.getByText('30 días de factura')).toBeTruthy()
    expect(screen.getByText('A confirmar')).toBeTruthy()
  })

  it('Datos: los datos con la etiqueta chica y "Pedir cambio" abre la hoja desde abajo', async () => {
    renderConQuery(<FichaProveedor id="p1" />)
    expect(screen.queryByRole('button', { name: 'Pedir cambio' })).toBeNull()
    await userEvent.press(await screen.findByRole('radio', { name: 'Datos' }))

    expect(screen.getAllByText('Ruta 2 km 40')).toHaveLength(2) // S3: la segunda línea y el bloque Dirección
    // S5: la dirección cargada y los datos fiscales están bloqueados: cada bloque pide el cambio.
    await userEvent.press(screen.getAllByRole('button', { name: 'Pedir cambio' })[0])
    const hoja = screen.getByLabelText('Pedir cambio de datos')
    expect(within(hoja).getByLabelText('Nueva razón social').props.value).toBe('Insumos del Sur SA')
  })
})

describe('pie fijo como el de la ficha del cliente', () => {
  it('"Nueva compra" va en el pie también en el panel de la tablet', async () => {
    conPermisos([...PERMISOS, { module: 'MOD_COMPRAS', canRead: true, canCreate: true }])
    renderConQuery(<FichaProveedor id="p1" />)

    await userEvent.press(await screen.findByRole('button', { name: 'Nueva compra' }))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/compras/nueva', params: { proveedor: 'p1' } })
    expect(screen.getByTestId('pie-ficha-proveedor')).toBeTruthy()
  })

  it('queda arriba de la barra del sistema y el desplazamiento no la vuelve a sumar', async () => {
    mockInsetInferior = 34
    conPermisos([...PERMISOS, { module: 'MOD_COMPRAS', canRead: true, canCreate: true }])
    renderConQuery(<FichaProveedor id="p1" />)

    expect(estilo(await screen.findByTestId('pie-ficha-proveedor-contenido')).paddingBottom).toBe(16 + 34)
    expect(StyleSheet.flatten(screen.getByTestId('ficha-scroll').props.contentContainerStyle).paddingBottom).toBe(16)
  })

  it('sin pie, el desplazamiento deja lugar para la barra del sistema', async () => {
    mockInsetInferior = 34
    renderConQuery(<FichaProveedor id="p1" />)

    expect(StyleSheet.flatten((await screen.findByTestId('ficha-scroll')).props.contentContainerStyle).paddingBottom).toBe(16 + 34)
    expect(screen.queryByTestId('pie-ficha-proveedor')).toBeNull()
  })
})

describe('estados (frame 12)', () => {
  it('mientras carga se ven esqueletos con la forma del hero y de las filas, no la ruedita', async () => {
    get.mockImplementation(() => new Promise(() => {}))
    renderConQuery(<FichaProveedor id="p1" conBarra />)

    expect(await screen.findByTestId('esqueleto-hero')).toBeTruthy()
    expect(screen.getAllByTestId('esqueleto-fila')).toHaveLength(2)
    expect(screen.getByText('Proveedor')).toBeTruthy()
    expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0)
  })

  it('mientras cargan las compras se ven esqueletos de fila', async () => {
    get.mockImplementation(async (url: string) => (url.startsWith('/api/v1/Compras') ? new Promise(() => {}) : detalle()))
    renderConQuery(<FichaProveedor id="p1" />)

    await userEvent.press(await screen.findByRole('radio', { name: 'Compras' }))
    expect(screen.getAllByTestId('esqueleto-fila').length).toBeGreaterThan(0)
  })
})
