import React from 'react'
import { cleanup, render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { subDays } from 'date-fns'
import { StyleSheet } from 'react-native'
import { marcaDeContorno, radii, themeColors } from '@/libs/theme'
import ComprasListScreen from '../../../../../app/(tabs)/compras/index'
import { cajaDe } from '@/core/ui/fw/__testing__/tema'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({ api: { get: (...a: unknown[]) => mockGet(...a) }, API_URL: 'x' }))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }), useLocalSearchParams: () => ({}) }))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }) }))
jest.mock('@/core/auth/RequirePermission', () => ({
  RequirePermission: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  usePermissions: () => ({ canDo: () => true, canRead: () => true, canCreate: () => true }),
}))
jest.mock('../../../../../app/(tabs)/compras/[id]', () => {
  const { Text: T } = require('react-native')
  return { CompraDetalle: ({ id }: { id: string }) => <T>{`detalle ${id}`}</T> }
})
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))

const ahora = new Date()
const compra = (o: Record<string, unknown>) => ({
  id: 'aaaa1111-0000-0000-0000-000000000000', proveedorId: 'p', razonSocialProveedor: 'Insumos del Sur SA', depositoId: 'd',
  nombreDeposito: 'Depósito Central', fecha: ahora.toISOString(), estado: 'NotaPedido', totalAmount: 358777, itemsCount: 8, eliminada: false, ...o,
})
const pagina = (items: unknown[], totalCount: number) => ({ items, page: 1, pageSize: 20, totalCount, totalPages: 1, hasNextPage: false })

/** Parámetros de la última llamada a GET /Compras (lo que se le pidió al servidor). */
function ultimaConsulta(): URLSearchParams {
  const urls = mockGet.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith('/api/v1/Compras?'))
  return new URLSearchParams(urls[urls.length - 1]!.split('?')[1])
}

function pantalla(ancho = 390) {
  mockDims.mockReturnValue({ width: ancho, height: 800, scale: 2, fontScale: 1 })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ComprasListScreen />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mockGet.mockReset()
  mockPush.mockReset()
  mockGet.mockImplementation((url: string) => {
    if (url.includes('borradores/mios')) {
      return Promise.resolve([{ id: 'b1', version: 1, proveedorId: 'p', proveedorNombre: 'Gorrión Mayorista', depositoId: 'd', fechaModificacion: ahora.toISOString(), cantidadLineas: 3 }])
    }
    if (url.includes('/resumen')) {
      return Promise.resolve({ totalComprado: 999, notasPedido: 4, confirmadas: 1, entregadas: 7, canceladas: 0, anuladas: 0 })
    }
    return Promise.resolve(pagina([
      compra({}),
      compra({ id: 'bbbb2222-0000-0000-0000-000000000000', razonSocialProveedor: 'Saphirus Distribución', fecha: subDays(ahora, 1).toISOString(), estado: 'Confirmado', itemsCount: 1 }),
    ], 5))
  })
})

describe('lista de compras', () => {
  it('arranca en Pendientes: pide nota de pedido y confirmadas al servidor, con contador y resumen del servidor', async () => {
    pantalla()
    expect(await screen.findByText('Mostrando 2 de 5')).toBeTruthy()
    expect(ultimaConsulta().getAll('Estados')).toEqual(['NotaPedido', 'Confirmado'])
    expect(ultimaConsulta().get('FechaDesde')).toBeNull()
    expect(screen.getByRole('radio', { name: 'Pendientes' })).toBeSelected()
    expect(await screen.findByText('4 notas de pedido · 1 por recibir')).toBeTruthy()
    // No se muestra el total comprado: el servidor suma monedas distintas.
    expect(screen.queryByText(/999/)).toBeNull()
    expect(screen.getByRole('header', { name: 'Hoy' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Ayer' })).toBeTruthy()
    // El proveedor es el título; el estado sale del chip único.
    const tarjeta = screen.getByRole('button', { name: /AAAA1111/ })
    expect(within(tarjeta).getByText('Insumos del Sur SA')).toBeTruthy()
    expect(within(tarjeta).getByText('Pendiente')).toBeTruthy()
    expect(within(tarjeta).getByText(/8 productos/)).toBeTruthy()
    expect(within(screen.getByRole('button', { name: /BBBB2222/ })).getByText('Por recibir')).toBeTruthy()
  })

  it('con el servidor que manda quién la cargó, la tarjeta lo muestra al lado del número y el depósito pasa al pie', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url.includes('borradores/mios')) return Promise.resolve([])
      if (url.includes('/resumen')) return Promise.resolve({ totalComprado: 0, notasPedido: 1, confirmadas: 0, entregadas: 0, canceladas: 0, anuladas: 0 })
      return Promise.resolve(pagina([compra({ creadoPor: 'Nacho Damiano' })], 1))
    })
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /AAAA1111/ })
    expect(within(tarjeta).getByText('AAAA1111 · Nacho Damiano')).toBeTruthy()
    expect(within(tarjeta).getByText(/8 productos/)).toBeTruthy()
  })

  it('con el servidor que dice cuándo llega, la compra por recibir lo muestra en el pie', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url.includes('borradores/mios')) return Promise.resolve([])
      if (url.includes('/resumen')) return Promise.resolve({ totalComprado: 0, notasPedido: 0, confirmadas: 1, entregadas: 0, canceladas: 0, anuladas: 0 })
      return Promise.resolve(pagina([compra({ estado: 'Confirmado', fechaEsperadaRecepcion: '2026-10-08' })], 1))
    })
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /AAAA1111/ })
    expect(within(tarjeta).getByText(/Llega jue 8$/)).toBeTruthy()
  })

  it('con el número correlativo del servidor (9C), la tarjeta dice C-00232 en vez del id', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url.includes('borradores/mios')) return Promise.resolve([])
      if (url.includes('/resumen')) return Promise.resolve({ totalComprado: 0, notasPedido: 1, confirmadas: 0, entregadas: 0, canceladas: 0, anuladas: 0 })
      return Promise.resolve(pagina([compra({ numero: 232, creadoPor: 'Nacho Damiano' })], 1))
    })
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /C-00232/ })
    expect(within(tarjeta).getByText('C-00232 · Nacho Damiano')).toBeTruthy()
  })

  it('con el servidor anterior (sin creadoPor) la tarjeta sigue mostrando el depósito al lado del número', async () => {
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /AAAA1111/ })
    expect(within(tarjeta).getByText('AAAA1111 · Depósito Central')).toBeTruthy()
    expect(within(tarjeta).queryByText(/productos · /)).toBeNull()
  })

  it('con el servidor que separa por moneda vuelve el total comprado, una cifra por moneda y con el mismo período', async () => {
    const base = mockGet.getMockImplementation()!
    mockGet.mockImplementation((url: string) => url.startsWith('/api/v1/Compras/resumen?')
      ? Promise.resolve({ totalComprado: 999, totalesPorMoneda: [{ moneda: 'ARS', total: 998 }, { moneda: 'USD', total: 1 }], notasPedido: 4, confirmadas: 1, entregadas: 7, canceladas: 0, anuladas: 0 })
      : base(url))
    pantalla()
    expect(await screen.findByText('Comprado (pendientes y recibidas): $ 998,00 · USD 1,00')).toBeTruthy()
    expect(screen.queryByText(/999/)).toBeNull()
    await userEvent.press(screen.getByRole('button', { name: '7 días' }))
    await waitFor(() => expect(ultimaConsulta().get('FechaDesde')).toMatch(/^\d{4}-\d{2}-\d{2}$/))
    const resumenes = mockGet.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith('/api/v1/Compras/resumen?'))
    expect(new URLSearchParams(resumenes.at(-1)!.split('?')[1]).get('FechaDesde')).toBe(ultimaConsulta().get('FechaDesde'))
  })

  it('con el servidor que recorta por pestaña, el importe de la pestaña va junto al contador (9B prioridad 3)', async () => {
    const base = mockGet.getMockImplementation()!
    mockGet.mockImplementation((url: string) => {
      if (!url.startsWith('/api/v1/Compras/resumen?')) return base(url)
      const estados = new URLSearchParams(url.split('?')[1]).getAll('Estados')
      const total = estados.includes('Entregado') ? 500 : 2118577
      return Promise.resolve({
        totalComprado: 999, totalesPorMoneda: [{ moneda: 'ARS', total }], estadosTotalesPorMoneda: estados,
        notasPedido: 4, confirmadas: 1, entregadas: 7, canceladas: 0, anuladas: 0,
      })
    })
    pantalla()
    expect(await screen.findByText('Mostrando 2 de 5')).toBeTruthy()
    const totales = await screen.findByTestId('totales-lista')
    expect(within(totales).getByText('Pendientes de recibir')).toBeTruthy()
    expect(StyleSheet.flatten(totales.props.style)).toMatchObject({ backgroundColor: themeColors.light.surface, borderRadius: radii.tarjetaPlana })
    expect(StyleSheet.flatten(totales.props.style).borderWidth).toBeUndefined()
    expect(within(totales).getByText('$ 2.118.577,00')).toBeTruthy()
    // Large system font: the amount shrinks to fit on one line, never split mid-number.
    expect(within(totales).getByText('$ 2.118.577,00').props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true })
    expect(screen.queryByText(/Comprado \(pendientes y recibidas\)/)).toBeNull()
    const resumenes = () => mockGet.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith('/api/v1/Compras/resumen?'))
    expect(new URLSearchParams(resumenes().at(-1)!.split('?')[1]).getAll('Estados')).toEqual(['NotaPedido', 'Confirmado'])
    await userEvent.press(screen.getByRole('radio', { name: 'Recibidas' }))
    expect(await within(await screen.findByTestId('totales-lista')).findByText('$ 500,00')).toBeTruthy()
    expect(new URLSearchParams(resumenes().at(-1)!.split('?')[1]).getAll('Estados')).toEqual(['Entregado'])
  })

  it('Recibidas y el período van como filtros al servidor', async () => {
    pantalla()
    await screen.findByText('Mostrando 2 de 5')
    await userEvent.press(screen.getByRole('radio', { name: 'Recibidas' }))
    await waitFor(() => expect(ultimaConsulta().getAll('Estados')).toEqual(['Entregado']))
    expect(await screen.findByText('7 recibidas')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: '7 días' }))
    await waitFor(() => expect(ultimaConsulta().get('FechaDesde')).toMatch(/^\d{4}-\d{2}-\d{2}$/))
    expect(ultimaConsulta().getAll('Estados')).toEqual(['Entregado'])
  })

  it('el buscador es la pastilla de las demás listas, con su rótulo y sin autocorrección', async () => {
    pantalla()
    await screen.findByText('Mostrando 2 de 5')
    const campo = screen.getByLabelText('Buscar')
    expect(campo.props).toMatchObject({ placeholder: 'Proveedor o número', autoCorrect: false })
    const caja = cajaDe(campo)
    expect(caja).toMatchObject({ minHeight: 56, borderRadius: radii.pastilla, backgroundColor: themeColors.light.surfaceAlt })
    expect(caja.borderWidth).toBeUndefined()
    expect(screen.getByText('Buscar')).toBeTruthy()
  })

  it('la búsqueda va al servidor después de una pausa, no con cada letra', async () => {
    pantalla()
    await screen.findByText('Mostrando 2 de 5')
    await userEvent.type(screen.getByLabelText('Buscar'), 'saph')
    expect(ultimaConsulta().get('SearchTerm')).toBeNull()
    await waitFor(() => expect(ultimaConsulta().get('SearchTerm')).toBe('saph'))
    const conBusqueda = mockGet.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('SearchTerm='))
    expect(conBusqueda.every((u) => u.includes('SearchTerm=saph'))).toBe(true)
  })

  it('Borradores muestra los del usuario que devuelve el servidor y se retoman al tocarlos', async () => {
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(await screen.findByText('Gorrión Mayorista')).toBeTruthy()
    expect(screen.getByText(/3 productos · Guardado hoy/)).toBeTruthy()
    expect(mockGet).toHaveBeenCalledWith('/api/v1/Compras/borradores/mios')
    // Tocar un borrador lo retoma en la compra nueva.
    await userEvent.press(screen.getByRole('button', { name: /Gorrión Mayorista/ }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/compras/nueva?borrador=b1')
  })

  it('en el teléfono tocar una tarjeta abre el detalle y el único "+" es "Nueva compra", al centro de la barra (ya no hay "Nueva venta" acá)', async () => {
    pantalla(390)
    await userEvent.press(await screen.findByRole('button', { name: /BBBB2222/ }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/compras/bbbb2222-0000-0000-0000-000000000000')
    expect(screen.getAllByLabelText('Nueva compra')).toHaveLength(1)
    expect(screen.queryByLabelText('Nueva venta')).toBeNull()
  })

  it('en tablet horizontal el selector de pestañas queda dentro de la columna de la lista (P17 A, MC-28)', async () => {
    pantalla(1200)
    await screen.findByText('Elegí una compra para ver el detalle.')
    expect(within(screen.getByTestId('two-pane-list')).getByTestId('selector-pestanas')).toBeTruthy()
  })

  it('en el teléfono el selector de pestañas sigue arriba, fuera de la lista', async () => {
    pantalla(390)
    expect(await screen.findByTestId('selector-pestanas')).toBeTruthy()
    expect(within(screen.getByTestId('two-pane-list')).queryByTestId('selector-pestanas')).toBeNull()
  })

  it('en tablet horizontal el detalle se abre al costado, sin salir de la lista', async () => {
    pantalla(1200)
    expect(await screen.findByText('Elegí una compra para ver el detalle.')).toBeTruthy()
    await userEvent.press(await screen.findByRole('button', { name: /BBBB2222/ }))
    expect(within(screen.getByTestId('two-pane-detail')).getByText('detalle bbbb2222-0000-0000-0000-000000000000')).toBeTruthy()
    expect(within(screen.getByTestId('two-pane-list')).getByRole('button', { name: /AAAA1111/ })).toBeTruthy()
    expect(screen.getAllByLabelText('Nueva compra')).toHaveLength(1)
    expect(mockPush).not.toHaveBeenCalled()
  })
})

describe('lista de compras: estados de pantalla', () => {
  const llamadasALaLista = () => mockGet.mock.calls.filter(([u]) => String(u).startsWith('/api/v1/Compras?')).length
  const llamadasABorradores = () => mockGet.mock.calls.filter(([u]) => String(u).includes('borradores/mios')).length
  /** La lista de compras contesta `lista`; los borradores, `borradores`; el resumen, vacío. */
  function conLista(lista: () => Promise<unknown>, borradores: () => Promise<unknown> = () => Promise.resolve([])) {
    mockGet.mockImplementation((url: string) => url.startsWith('/api/v1/Compras?') ? lista()
      : url.includes('borradores/mios') ? borradores() : Promise.resolve({}))
  }

  it('mientras carga muestra los esqueletos de las filas', async () => {
    conLista(() => new Promise(() => {}))
    pantalla()
    expect(await screen.findByLabelText('Cargando')).toBeTruthy()
    expect(screen.getAllByTestId('esqueleto-fila')).toHaveLength(2)
  })

  it('sin compras muestra el estado vacío con su texto', async () => {
    conLista(() => Promise.resolve(pagina([], 0)))
    pantalla()
    expect(await screen.findByRole('header', { name: 'No hay compras con estos filtros.' })).toBeTruthy()
  })

  it('con error del servidor avisa y Reintentar vuelve a pedir la lista', async () => {
    conLista(() => Promise.reject(new Error('boom')))
    pantalla()
    expect(await screen.findByText('No se pudieron cargar las compras.')).toBeTruthy()
    const antes = llamadasALaLista()
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(llamadasALaLista()).toBeGreaterThan(antes))
  })

  it('sin red y sin compras muestra la pantalla de sin conexión; Reintentar vuelve a pedir', async () => {
    conLista(() => Promise.reject(new TypeError('Network request failed')))
    pantalla()
    expect(await screen.findByRole('header', { name: 'No pudimos cargar las compras' })).toBeTruthy()
    expect(screen.getByText('Parece que no hay señal. Probá de nuevo en un rato.')).toBeTruthy()
    const antes = llamadasALaLista()
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(llamadasALaLista()).toBeGreaterThan(antes))
  })

  describe('sin red y sin nada guardado (la consulta queda en pausa, sin error)', () => {
    beforeEach(() => { onlineManager.setOnline(false) })
    // Volver a estar en línea despierta las consultas en pausa: primero se desmonta la pantalla.
    afterEach(() => { cleanup(); onlineManager.setOnline(true) })

    it('compras: muestra la pantalla de sin conexión con Reintentar, no el vacío', async () => {
      conLista(() => Promise.resolve(pagina([], 0)))
      pantalla()
      expect(await screen.findByRole('header', { name: 'No pudimos cargar las compras' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
      expect(screen.queryByRole('header', { name: 'No hay compras con estos filtros.' })).toBeNull()
      expect(llamadasALaLista()).toBe(0)
    })

    it('borradores: muestra la pantalla de sin conexión, no el vacío', async () => {
      conLista(() => Promise.resolve(pagina([], 0)))
      pantalla()
      await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
      expect(await screen.findByRole('header', { name: 'No pudimos cargar los borradores' })).toBeTruthy()
      expect(screen.queryByRole('header', { name: 'No tenés borradores.' })).toBeNull()
    })
  })

  it('Borradores: esqueletos mientras carga y vacío con su texto', async () => {
    let contestar: (v: unknown) => void = () => {}
    conLista(() => Promise.resolve(pagina([], 0)), () => new Promise((ok) => { contestar = ok }))
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(await screen.findByLabelText('Cargando')).toBeTruthy()
    contestar([])
    expect(await screen.findByRole('header', { name: 'No tenés borradores.' })).toBeTruthy()
  })

  it('Borradores: con error avisa y Reintentar los vuelve a pedir', async () => {
    conLista(() => Promise.resolve(pagina([], 0)), () => Promise.reject(new Error('boom')))
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(await screen.findByText('No se pudieron cargar los borradores.')).toBeTruthy()
    const antes = llamadasABorradores()
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(llamadasABorradores()).toBeGreaterThan(antes))
  })

  it('Borradores: sin red muestra la pantalla de sin conexión', async () => {
    conLista(() => Promise.resolve(pagina([], 0)), () => Promise.reject(new TypeError('Network request failed')))
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(await screen.findByRole('header', { name: 'No pudimos cargar los borradores' })).toBeTruthy()
  })
})

describe.each(['light', 'dark'] as const)('revisión visual de compras (%s)', () => {
  it('MC-10: los dos grupos de chips dicen qué filtran (Fecha y Tipo)', async () => {
    pantalla()
    expect(await screen.findByText('Fecha')).toBeTruthy()
    expect(screen.getByText('Tipo')).toBeTruthy()
    await userEvent.press(screen.getByRole('radio', { name: 'Recibidas' }))
    expect(screen.queryByText('Tipo')).toBeNull()
  })

  it('MC-11: mientras cargan, el lugar de la tarjeta de totales no salta al llegar los datos', async () => {
    mockGet.mockImplementation(() => new Promise(() => {}))
    pantalla()
    const esqueleto = await screen.findByTestId('totales-cargando')
    expect(StyleSheet.flatten(esqueleto.props.style)).toMatchObject({ borderRadius: radii.tarjetaPlana })
  })

  it('MC-9: un borrador con una sola línea dice "1 producto"', async () => {
    mockGet.mockImplementation((url: string) => (url.includes('borradores/mios')
      ? Promise.resolve([{ id: 'b1', version: 1, proveedorId: 'p', proveedorNombre: 'Gorrión Mayorista', depositoId: 'd', fechaModificacion: ahora.toISOString(), cantidadLineas: 1 }])
      : Promise.resolve(pagina([], 0))))
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(await screen.findByText(/1 producto · Guardado/)).toBeTruthy()
    expect(StyleSheet.flatten(screen.getByRole('button', { name: /Gorrión Mayorista/ }).props.style)).toMatchObject({ borderRadius: radii.tarjetaPlana })
  })

  it('MC-25: en tablet la compra elegida queda marcada y las demás no', async () => {
    pantalla(1200)
    expect(screen.queryByTestId('fila-elegida')).toBeNull()
    await userEvent.press(await screen.findByRole('button', { name: /BBBB2222/ }))
    const marcada = await screen.findAllByTestId('fila-elegida')
    expect(marcada).toHaveLength(1)
    // The card draws the outline; the wrapper must not add a second one.
    expect(StyleSheet.flatten(marcada[0]!.props.style).borderWidth).toBeUndefined()
    const tarjeta = within(marcada[0]!).getByRole('button', { name: /BBBB2222/ })
    // The chosen card has the thick outline and is announced as selected.
    expect(tarjeta.props.accessibilityState).toMatchObject({ selected: true })
    expect(StyleSheet.flatten(tarjeta.props.style)).toMatchObject(marcaDeContorno(themeColors.light, true, themeColors.light.surface))
  })

  it('MC-32: el panel vacío de la tablet es la pantalla vacía común (ícono y título)', async () => {
    pantalla(1200)
    expect(await screen.findByRole('header', { name: 'Elegí una compra para ver el detalle.' })).toBeTruthy()
  })
})

describe('compras: on a tablet the primary action sits in the top bar', () => {
  it.each([768, 1200])('on a %s wide tablet "Nueva compra" is beside the title and nothing floats', async (ancho) => {
    pantalla(ancho)
    await screen.findByText('Mostrando 2 de 5')
    expect(within(screen.getByTestId('topbar-accion')).getByRole('button', { name: 'Nueva compra' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Nueva compra' })).toHaveLength(1)
  })

  it('on a phone the top bar has no action', async () => {
    pantalla(390)
    await screen.findByText('Mostrando 2 de 5')
    expect(screen.queryByTestId('topbar-accion')).toBeNull()
  })
})
