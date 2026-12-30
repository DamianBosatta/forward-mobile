import { radii, space } from '@/libs/theme'
import React from 'react'
import { ALTO_FAB } from '@/core/ui/fw/espacioDelFab'
import { SectionList, Linking, StyleSheet } from 'react-native'
import { fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import ClientesScreen from '../../../../app/(tabs)/socios/index'
import { api } from '@/core/api/client'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../__testing__/ayuda'

const mockPush = jest.fn()
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() } }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))

const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho(), isLarge: mockAncho() >= 600, isTablet: mockAncho() >= 600 }),
}))

const get = api.get as jest.Mock
const urlsDeLista = () => get.mock.calls.map(([url]) => String(url)).filter(u => u.startsWith('/api/v1/socios-comerciales?'))

beforeEach(() => {
  jest.clearAllMocks()
  mockAncho.mockReturnValue(390)
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true, canCreate: true }])
  get.mockResolvedValue(pagina([clienteDeLista()], 142))
})

it('la dirección es el título y el nombre va en una línea aparte, nunca pegados', async () => {
  renderConQuery(<ClientesScreen />)

  expect(await screen.findByText('Av. del Valle 89')).toBeTruthy()
  expect(screen.getByText('Chela · Kiosco Chela')).toBeTruthy()
  expect(screen.queryByText(/Av\. del Valle 89.*Kiosco/)).toBeNull()
})

it('muestra el vendedor responsable de un cliente ajeno cuando el servidor lo manda', async () => {
  get.mockResolvedValue(pagina([clienteDeLista({ esPropio: false, vendedorResponsableNombre: 'Lucía R.' })], 1))
  renderConQuery(<ClientesScreen />)

  expect(await screen.findByText('Vende: Lucía R.')).toBeTruthy()
})

it('sin vendedor responsable (null) la tarjeta no dice nada de vendedor', async () => {
  get.mockResolvedValue(pagina([clienteDeLista({ vendedorResponsableNombre: null })], 1))
  renderConQuery(<ClientesScreen />)

  await screen.findByText('Av. del Valle 89')
  expect(screen.queryByText(/Vende:/)).toBeNull()
})

it('pide la cartera al servidor (solo clientes, activos, agenda) y muestra el total de clientes', async () => {
  renderConQuery(<ClientesScreen />)

  expect(await screen.findByText('142 clientes')).toBeTruthy()
  const url = urlsDeLista()[0]
  expect(url).toContain('tipo=1')
  expect(url).toContain('activo=true')
  expect(url).toContain('agenda=true')
})

it('la búsqueda va al servidor una sola vez, después de dejar de tipear', async () => {
  renderConQuery(<ClientesScreen />)
  await screen.findByText('Av. del Valle 89')
  const campo = screen.getByLabelText('Buscar cliente')

  fireEvent.changeText(campo, 'V')
  fireEvent.changeText(campo, 'Va')
  fireEvent.changeText(campo, 'Valle')
  expect(urlsDeLista().some(u => u.includes('searchTerm'))).toBe(false)

  await waitFor(() => expect(urlsDeLista().some(u => u.includes('searchTerm=Valle'))).toBe(true))
  expect(urlsDeLista().filter(u => u.includes('searchTerm'))).toHaveLength(1)
})

it('sin permiso del servidor para ver el saldo, la tarjeta no lo muestra', async () => {
  get.mockResolvedValue(pagina([clienteDeLista({ puedeVerSaldo: false, saldoAmount: 186420 })], 1))
  renderConQuery(<ClientesScreen />)

  await screen.findByText('Av. del Valle 89')
  expect(screen.queryByText('Me debe')).toBeNull()
  expect(screen.queryByText(/\$/)).toBeNull()
})

it('si el servidor rechaza, se ve su mensaje', async () => {
  get.mockRejectedValue(new Error('No tenés permisos para esta acción.'))
  renderConQuery(<ClientesScreen />)

  expect(await screen.findByText('No tenés permisos para esta acción.')).toBeTruthy()
})

it('en teléfono, tocar el cliente abre su ficha', async () => {
  renderConQuery(<ClientesScreen />)
  await userEvent.press(await screen.findByRole('button', { name: /Av\. del Valle 89/ }))

  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/socios/[id]', params: { id: 'c1' } })
})

it('en tablet ancha, la ficha se abre al lado de la lista', async () => {
  mockAncho.mockReturnValue(1024)
  get.mockImplementation(async (url: string) =>
    url.startsWith('/api/v1/socios-comerciales?') ? pagina([clienteDeLista()], 1)
      : url.startsWith('/api/v1/Ventas') ? pagina([], 0)
      : { ...clienteDeLista(), puedeVerCuentaCorriente: false, condicionIva: 'Monotributo' },
  )
  renderConQuery(<ClientesScreen />)
  await userEvent.press(await screen.findByRole('button', { name: /Av\. del Valle 89/ }))

  expect(mockPush).not.toHaveBeenCalled()
  expect(await screen.findByRole('radio', { name: 'Datos' })).toBeTruthy()
})

it('sin permiso de alta no hay botón de nuevo cliente', async () => {
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true, canCreate: false }])
  renderConQuery(<ClientesScreen />)

  await screen.findByText('Av. del Valle 89')
  expect(screen.queryByLabelText('Nuevo cliente')).toBeNull()
})

describe('deuda vencida y saldo de la cartera (servidor con PR #882)', () => {
  it('la tarjeta del cliente con deuda vencida lleva el chip; la del que no tiene, no', async () => {
    get.mockResolvedValue(pagina([
      clienteDeLista({ tieneDeudaVencida: true, deudaVencidaAmount: 86400 }),
      clienteDeLista({ id: 'c2', direccion: 'Brandsen 3314', tieneDeudaVencida: false, deudaVencidaAmount: 0 }),
    ], 2))
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByRole('button', { name: /Av\. del Valle 89.*Vencido \$ 86\.400,00/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Brandsen 3314/ }).props.accessibilityLabel).not.toMatch(/Vencido/)
    expect(screen.getAllByText('Vencido $ 86.400,00')).toHaveLength(1)
  })

  it('con el saldo total del servidor, el contador lo muestra; nunca lo suma el teléfono', async () => {
    get.mockResolvedValue({ ...pagina([clienteDeLista()], 142), saldoTotal: 4812330 })
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByText('142 clientes')).toBeTruthy()
    const resumen = screen.getByTestId('pie-clientes')
    expect(within(resumen).getByText('Me deben en total')).toBeTruthy()
    expect(within(resumen).getByText(/\$ 4\.812\.330/)).toBeTruthy()
  })

  it('el saldo total llega solo en la página 1: al cargar más se mantiene', async () => {
    get.mockImplementation(async (url: string) =>
      url.includes('pageNumber=2')
        ? { ...pagina([clienteDeLista({ id: 'c2', direccion: 'Brandsen 3314' })], 142), page: 2, saldoTotal: null }
        : { ...pagina([clienteDeLista()], 142), hasNextPage: true, saldoTotal: 4812330 },
    )
    renderConQuery(<ClientesScreen />)
    await screen.findByText(/\$ 4\.812\.330/)

    fireEvent(screen.UNSAFE_getByType(SectionList), 'onEndReached')

    expect(await screen.findByText('Brandsen 3314')).toBeTruthy()
    expect(urlsDeLista().some(u => u.includes('pageNumber=2'))).toBe(true)
    expect(within(screen.getByTestId('pie-clientes')).getByText(/\$ 4\.812\.330/)).toBeTruthy()
  })

  it('si el servidor no da el saldo total (null) o es un servidor anterior, queda solo la cantidad y sin chips', async () => {
    get.mockResolvedValue({ ...pagina([clienteDeLista()], 142), saldoTotal: null })
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByText('142 clientes')).toBeTruthy()
    expect(screen.queryByText('Me deben en total')).toBeNull()
    expect(screen.queryByText(/^Vencido \$/)).toBeNull()
  })
})

describe('localidad y filtros (9C)', () => {
  it('la tarjeta muestra la localidad en una línea aparte', async () => {
    get.mockResolvedValue(pagina([clienteDeLista({ localidad: 'Ramos Mejía' })], 1))
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByText('Chela · Kiosco Chela · Ramos Mejía')).toBeTruthy()
  })

  it('"Con deuda vencida" le pide el filtro al servidor, y tocarlo de nuevo lo saca', async () => {
    renderConQuery(<ClientesScreen />)
    await screen.findByText('Av. del Valle 89')

    await userEvent.press(screen.getByRole('button', { name: 'Con deuda vencida' }))
    await waitFor(() => expect(urlsDeLista().some(u => u.includes('conDeudaVencida=true'))).toBe(true))
    expect(screen.getByRole('button', { name: 'Con deuda vencida', selected: true })).toBeTruthy()

    await userEvent.press(screen.getByRole('button', { name: 'Con deuda vencida' }))
    expect(screen.getByRole('button', { name: 'Con deuda vencida', selected: false })).toBeTruthy()
  })

  it('las localidades salen del servidor y elegir una filtra por ella', async () => {
    get.mockImplementation(async (url: string) =>
      url === '/api/v1/socios-comerciales/localidades' ? ['Castelar', 'Haedo'] : pagina([clienteDeLista()], 1),
    )
    renderConQuery(<ClientesScreen />)

    await userEvent.press(await screen.findByRole('button', { name: 'Haedo' }))

    await waitFor(() => expect(urlsDeLista().some(u => u.includes('localidad=Haedo'))).toBe(true))
  })

  it('con filtros y sin resultados, lo dice', async () => {
    get.mockResolvedValue(pagina([], 0))
    renderConQuery(<ClientesScreen />)
    await screen.findByText('Todavía no hay clientes en tu cartera.')

    await userEvent.press(screen.getByRole('button', { name: 'Con deuda vencida' }))

    expect(await screen.findByText('Ningún cliente coincide con los filtros.')).toBeTruthy()
  })
})

it('con un servidor sin el endpoint de localidades (responde 400 por la ruta {id}, o 404) no lo registra como error', async () => {
  renderConQuery(<ClientesScreen />)
  await screen.findByText('Av. del Valle 89')

  const llamada = get.mock.calls.find(([url]) => url === '/api/v1/socios-comerciales/localidades')
  expect(llamada?.[1]).toEqual(expect.objectContaining({ estadosEsperados: expect.arrayContaining([400, 404]) }))
})

describe('lámina Clientes (bloque 12, T7)', () => {
  it('con permiso de alta, el botón fijo "Nuevo cliente" abre el alta', async () => {
    renderConQuery(<ClientesScreen />)

    await userEvent.press(await screen.findByRole('button', { name: 'Nuevo cliente' }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/socios/nuevo')
  })

  it('la pastilla "Mi cartera" dice cuántos son; con una búsqueda o un filtro ya no (el total sería otro)', async () => {
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByRole('button', { name: 'Mi cartera · 142' })).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Con deuda vencida' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Mi cartera/ })).toBeNull())
  })

  it('cada fila con teléfono tiene WhatsApp a un toque, que no abre la ficha', async () => {
    const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    renderConQuery(<ClientesScreen />)

    await screen.findByText('Av. del Valle 89')
    await userEvent.press(screen.getByRole('button', { name: 'WhatsApp a Chela · Kiosco Chela' }))
    expect(abrir).toHaveBeenCalledWith(expect.stringContaining('wa.me/'))
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('sin teléfono el WhatsApp lo dice y no hay Llamar en la fila', async () => {
    get.mockResolvedValue(pagina([clienteDeLista({ telefono: '' })], 1))
    renderConQuery(<ClientesScreen />)

    await screen.findByText('Av. del Valle 89')
    expect(screen.getByRole('button', { name: 'WhatsApp a Chela · Kiosco Chela, sin teléfono' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Llamar' })).toBeNull()
  })

  it('el cliente con deuda vencida muestra cuánto, solo si el servidor deja ver el saldo', async () => {
    get.mockResolvedValue(pagina([
      clienteDeLista({ tieneDeudaVencida: true, deudaVencidaAmount: 84300 }),
      clienteDeLista({ id: 'c2', direccion: 'Brandsen 3314', tieneDeudaVencida: true, deudaVencidaAmount: 500, puedeVerSaldo: false }),
    ], 2))
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByText('Vencido $ 84.300,00')).toBeTruthy()
    expect(screen.queryByText(/Vencido \$ 500/)).toBeNull()
  })
})

describe('lista de clientes como el diseño (D6c)', () => {
  // Propuesta "Clientes como venta" (frame 1): las filas de cada letra van en una tarjeta sin borde ni sombra.
  it('la fila va plana, sin tarjeta propia ni sombra', async () => {
    renderConQuery(<ClientesScreen />)

    const fila = await screen.findByRole('button', { name: /Av\. del Valle 89/ })
    const estilo = StyleSheet.flatten(fila.props.style)
    expect(estilo.borderRadius).toBeUndefined()
    expect(estilo.marginHorizontal).toBeUndefined()
    expect(estilo.shadowOpacity).toBeUndefined()
    expect(estilo.elevation).toBeUndefined()
  })

  it('la cantidad de clientes va arriba de la lista y, en tablet, "Nuevo cliente" no va con él', async () => {
    mockAncho.mockReturnValue(768)
    renderConQuery(<ClientesScreen />)

    await screen.findByText('142 clientes')
    const cabecera = screen.getByTestId('pie-clientes')
    expect(within(cabecera).getByText('142 clientes')).toBeTruthy()
    expect(within(cabecera).queryByRole('button', { name: 'Nuevo cliente' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Nuevo cliente' })).toBeTruthy()
  })

  it('en teléfono no hay botón flotante: el único "+" de Nuevo cliente es el central de la barra, y la lista no deja espacio de más', async () => {
    renderConQuery(<ClientesScreen />)

    await screen.findByText('142 clientes')
    expect(screen.getAllByRole('button', { name: 'Nuevo cliente' })).toHaveLength(1)
    expect(within(screen.getByTestId('barra-centro')).getByRole('button', { name: 'Nuevo cliente' })).toBeTruthy()
    const lista = screen.UNSAFE_getByType(SectionList)
    expect(StyleSheet.flatten(lista.props.contentContainerStyle).paddingBottom).toBeLessThan(ALTO_FAB + 24)
  })

  it('en tablet "Nuevo cliente" va en la barra de arriba, al lado del título, y la lista no reserva lugar para una pastilla flotante (S10)', async () => {
    mockAncho.mockReturnValue(768)
    renderConQuery(<ClientesScreen />)

    await screen.findByText('142 clientes')
    expect(screen.getByRole('header', { name: 'Clientes' })).toBeTruthy()
    expect(within(screen.getByTestId('topbar-accion')).getByText('Nuevo cliente')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Nuevo cliente' })).toHaveLength(1)
    const lista = screen.UNSAFE_getByType(SectionList)
    expect(StyleSheet.flatten(lista.props.contentContainerStyle).paddingBottom).toBe(space[6])
  })

  it('sin permiso de alta el contador sigue y no hay botón', async () => {
    mockAncho.mockReturnValue(768)
    conPermisos([{ module: 'MOD_CLIENTES', canRead: true, canCreate: false }])
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByText('142 clientes')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Nuevo cliente' })).toBeNull()
  })

  it('el cliente que el servidor no deja ver dice que es de otro vendedor, en vez de saldo', async () => {
    get.mockResolvedValue(pagina([clienteDeLista({ puedeVerSaldo: false, saldoAmount: 0 })], 1))
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByText('Cliente de otro vendedor')).toBeTruthy()
    expect(screen.queryByText('Al día')).toBeNull()
  })

  it('el cliente sin saldo pendiente dice "Al día"', async () => {
    get.mockResolvedValue(pagina([clienteDeLista({ saldoAmount: 0 })], 1))
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByText('Al día')).toBeTruthy()
  })

  it('"Al día" y el vendedor de un cliente ajeno van los dos en la fila', async () => {
    get.mockResolvedValue(pagina([clienteDeLista({ esPropio: false, saldoAmount: 0, vendedorResponsableNombre: 'Lucía R.' })], 1))
    renderConQuery(<ClientesScreen />)

    expect(await screen.findByText('Al día')).toBeTruthy()
    expect(screen.getByText('Vende: Lucía R.')).toBeTruthy()
  })
})

it('en el teléfono la barra de abajo sigue a la vista en Clientes (lámina CalleMiDia)', async () => {
  renderConQuery(<ClientesScreen />)

  expect(await screen.findByText('Av. del Valle 89')).toBeTruthy()
  expect(screen.getByText('Mi día')).toBeTruthy()
})

it('pide la cartera ordenada por dirección', async () => {
  renderConQuery(<ClientesScreen />)

  await screen.findByText('Av. del Valle 89')
  expect(urlsDeLista()[0]).toContain('OrdenarPor=Direccion')
  expect(urlsDeLista()[0]).not.toContain('Desc=')
})

it('muestra un encabezado por letra de la dirección (sin tildes, "#" para lo que no empieza con letra) y los sin dirección al final', async () => {
  get.mockResolvedValue(pagina([
    clienteDeLista({ id: 'a', direccion: 'Álvarez 12' }),
    clienteDeLista({ id: 'b', direccion: 'Belgrano 1' }),
    clienteDeLista({ id: 'n', direccion: '25 de Mayo 5' }),
    clienteDeLista({ id: 's', direccion: undefined }),
  ], 4))
  renderConQuery(<ClientesScreen />)

  await screen.findByText('Álvarez 12')
  expect(screen.getByTestId('encabezado-letra-A')).toBeTruthy()
  expect(screen.getByTestId('encabezado-letra-B')).toBeTruthy()
  expect(screen.getByTestId('encabezado-letra-#')).toBeTruthy()
  expect(screen.getByTestId('encabezado-letra-Sin dirección')).toBeTruthy()
  expect(screen.getByText('4 clientes')).toBeTruthy()
})

it('el buscador dice por qué se puede buscar', async () => {
  renderConQuery(<ClientesScreen />)
  await screen.findByText('Av. del Valle 89')

  expect(screen.getByPlaceholderText('Buscar dirección, nombre o CUIT')).toBeTruthy()
})

it('en tablet la lista termina con el margen de la pantalla: nada flota sobre la última fila (S10)', async () => {
  mockAncho.mockReturnValue(768)
  renderConQuery(<ClientesScreen />)
  await screen.findByText('Av. del Valle 89')

  const { paddingBottom } = screen.UNSAFE_getByType(SectionList).props.contentContainerStyle
  // space[6] of screen margin plus the bottom inset (0 in tests); the action is in the top bar.
  expect(paddingBottom).toBe(space[6])
  expect(within(screen.getByTestId('topbar-accion')).getByRole('button', { name: 'Nuevo cliente' })).toBeTruthy()
})

it('la dirección de la fila admite dos líneas', async () => {
  renderConQuery(<ClientesScreen />)

  expect((await screen.findByText('Av. del Valle 89')).props.numberOfLines).toBe(2)
})
