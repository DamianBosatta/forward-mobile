import React from 'react'
import { Alert, Text } from 'react-native'
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { addDays, subDays } from 'date-fns'
import { diaArgentina } from '@/core/utils/fecha'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { formatImporte } from '@/core/ui/fw'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { ListaVentasNueva } from '../../components/ListaVentasNueva'

const mockGet = jest.fn()
const { StyleSheet } = require('react-native')
const { themeColors, useThemeStore } = require('@/libs/theme')
jest.mock('@/core/api/client', () => ({ api: { get: (...a: unknown[]) => mockGet(...a) }, API_URL: 'x' }))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }) }))
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))

const ahora = new Date()
const venta = (o: Record<string, unknown>) => ({
  id: 'v1', codigoPedido: 'A00418', vendedorNombre: 'Emanuel Parraquini', direccionCliente: 'Juan B. Justo 6376',
  nombreFantasiaCliente: 'Carlos', razonSocialCliente: 'Carlos SRL', fecha: ahora.toISOString(), estado: 'Confirmada',
  totalAmount: 214560, tipoOperacion: 2, ...o,
})
const pagina = (items: unknown[], totalCount: number) => ({ items, page: 1, pageSize: 20, totalCount, totalPages: 1, hasNextPage: false })

/** Parámetros de la última llamada a GET /Ventas (lo que se le pidió al servidor). */
function ultimaConsulta(): URLSearchParams {
  const urls = mockGet.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith('/api/v1/Ventas?'))
  return new URLSearchParams(urls[urls.length - 1]!.split('?')[1])
}

function pantalla(ancho = 390) {
  mockDims.mockReturnValue({ width: ancho, height: 800, scale: 2, fontScale: 1 })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ListaVentasNueva detalle={(id) => <Text>{`detalle ${id}`}</Text>} />
    </QueryClientProvider>,
  )
}

/** MV-08: período y estado viven en la hoja "Filtros"; se abre antes de elegir. */
const abrirFiltros = () => userEvent.press(screen.getByRole('button', { name: /^Filtros/ }))
const aplicarFiltros = () => userEvent.press(screen.getByRole('button', { name: 'Aplicar' }))

beforeEach(() => {
  mockGet.mockReset()
  mockPush.mockReset()
  mockGet.mockImplementation((url: string) => {
    if (url.includes('borradores/mios')) {
      return Promise.resolve([{ id: 'b1', version: 1, clienteId: 'c', clienteNombre: 'Almacén Luis', depositoId: 'd', fechaModificacion: ahora.toISOString(), cantidadLineas: 3 }])
    }
    return Promise.resolve(pagina([
      venta({}),
      venta({ id: 'v2', codigoPedido: 'A00415', direccionCliente: 'Brandsen 3314', nombreFantasiaCliente: 'Sofía', fecha: subDays(ahora, 1).toISOString(), estado: 'Entregada' }),
    ], 61))
  })
})

describe('lista de ventas nueva', () => {
  it('arranca en Pedidos de los últimos 30 días, agrupa por día y el contador es del servidor', async () => {
    pantalla()
    expect(await screen.findByText('Mostrando 2 de 61')).toBeTruthy()
    const q = ultimaConsulta()
    expect(q.get('tipoOperacion')).toBe('2')
    expect(q.get('fechaDesde')).toBe(diaArgentina(subDays(ahora, 29).getTime()))
    expect(q.get('estado')).toBeNull()
    expect(screen.getByRole('radio', { name: 'Pedidos' })).toBeSelected()
    expect(screen.getByRole('header', { name: 'Hoy' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Ayer' })).toBeTruthy()
    // La dirección identifica al cliente; el nombre va en línea aparte.
    const tarjeta = screen.getByRole('button', { name: /A00418/ })
    expect(within(tarjeta).getByText('Juan B. Justo 6376')).toBeTruthy()
    expect(within(tarjeta).getByText('Carlos')).toBeTruthy()
    expect(within(tarjeta).getByText('Confirmado')).toBeTruthy()
  })

  it('un presupuesto muestra su número (P-00003), no el comienzo del id', async () => {
    mockGet.mockResolvedValue(pagina([venta({ id: '01a2c18f-7704', codigoPedido: null, codigoPresupuesto: 'P-00003', tipoOperacion: 1, estado: 'Pendiente' })], 1))
    pantalla()
    expect(await screen.findByRole('button', { name: /P-00003/ })).toBeTruthy()
    expect(screen.queryByText(/01A2C18F/)).toBeNull()
  })

  it('Presupuestos, estado y período van como filtros al servidor', async () => {
    pantalla()
    await screen.findByText('Mostrando 2 de 61')
    await userEvent.press(screen.getByRole('radio', { name: 'Presupuestos' }))
    await waitFor(() => expect(ultimaConsulta().get('tipoOperacion')).toBe('1'))
    await abrirFiltros()
    await userEvent.press(screen.getByRole('radio', { name: 'Por autorizar' }))
    await waitFor(() => expect(ultimaConsulta().get('estado')).toBe('PendienteAutorizacion'))
    await userEvent.press(screen.getByRole('button', { name: 'Todo' }))
    await waitFor(() => expect(ultimaConsulta().get('fechaDesde')).toBeNull())
    await aplicarFiltros()
    expect(ultimaConsulta().get('tipoOperacion')).toBe('1')
    // Con estado elegido el contador sigue siendo el del servidor.
    expect(screen.getByText('Mostrando 2 de 61')).toBeTruthy()
  })

  it('la búsqueda va al servidor después de una pausa, no con cada letra', async () => {
    pantalla()
    await screen.findByText('Mostrando 2 de 61')
    await userEvent.type(screen.getByLabelText('Buscar'), 'luis')
    expect(ultimaConsulta().get('searchTerm')).toBeNull()
    await waitFor(() => expect(ultimaConsulta().get('searchTerm')).toBe('luis'))
    const conBusqueda = mockGet.mock.calls.filter(([u]) => String(u).includes('searchTerm=')).map(([u]) => String(u))
    expect(conBusqueda.every((u) => u.includes('searchTerm=luis'))).toBe(true)
  })

  it('Borradores muestra los del usuario que devuelve el servidor', async () => {
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(await screen.findByText('Almacén Luis')).toBeTruthy()
    expect(screen.getByText(/3 líneas · Guardado hoy/)).toBeTruthy()
    expect(mockGet).toHaveBeenCalledWith('/api/v1/Ventas/borradores/mios')
  })

  it('tocar un borrador pregunta si sigue como pedido o presupuesto y lo abre en la venta nueva', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botones) => botones?.find((b) => b.text === 'Como pedido')?.onPress?.())
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    await userEvent.press(await screen.findByRole('button', { name: /Almacén Luis/ }))
    expect(alerta).toHaveBeenCalledWith('Retomar borrador', 'Almacén Luis', expect.any(Array))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/nueva?borrador=b1&tipo=Pedido')
    alerta.mockRestore()
  })

  it('en el teléfono tocar una tarjeta abre el detalle de la venta', async () => {
    pantalla(390)
    await userEvent.press(await screen.findByRole('button', { name: /A00415/ }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/v2')
  })

  it('en tablet horizontal el selector de pestañas queda dentro de la columna de la lista (P17 A, MV-26)', async () => {
    pantalla(1200)
    await screen.findByText('Elegí una venta para ver el detalle.')
    const lista = within(screen.getByTestId('two-pane-list'))
    expect(lista.getByTestId('selector-pestanas')).toBeTruthy()
    expect(lista.getByRole('radio', { name: 'Borradores' })).toBeTruthy()
  })

  it('en el teléfono el selector de pestañas sigue arriba de la lista, fuera de ella', async () => {
    pantalla(390)
    expect(await screen.findByRole('radio', { name: 'Borradores' })).toBeTruthy()
    expect(within(screen.getByTestId('two-pane-list')).queryByRole('radio', { name: 'Borradores' })).toBeNull()
  })

  it('en tablet horizontal el detalle se abre al costado, sin salir de la lista', async () => {
    pantalla(1200)
    expect(await screen.findByText('Elegí una venta para ver el detalle.')).toBeTruthy()
    await userEvent.press(await screen.findByRole('button', { name: /A00415/ }))
    expect(within(screen.getByTestId('two-pane-detail')).getByText('detalle v2')).toBeTruthy()
    expect(within(screen.getByTestId('two-pane-list')).getByRole('button', { name: /A00418/ })).toBeTruthy()
    expect(mockPush).not.toHaveBeenCalled()
  })
})

describe('lista de ventas nueva: entrega y motivo en la tarjeta (forward-system #884)', () => {
  function conVentas(items: unknown[]) {
    mockGet.mockImplementation((url: string) => Promise.resolve(url.includes('borradores/mios') ? [] : pagina(items, items.length)))
  }

  it('la tarjeta dice el día de entrega al lado de la hora', async () => {
    conVentas([venta({ fechaEntrega: ahora.toISOString() })])
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /A00418/ })
    expect(within(tarjeta).getByText(/ · Entrega hoy$/)).toBeTruthy()
  })

  it('una venta por autorizar dice el motivo en lugar de la entrega', async () => {
    conVentas([venta({ estado: 'PendienteAutorizacion', fechaEntrega: ahora.toISOString(), motivoPendienteAutorizacion: 32 })])
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /A00418/ })
    expect(within(tarjeta).getByText('Por autorizar')).toBeTruthy()
    expect(within(tarjeta).getByText(/ · Supera el tope de crédito del cliente$/)).toBeTruthy()
    expect(within(tarjeta).queryByText(/Entrega/)).toBeNull()
  })

  it('con más de un motivo dice el primero y cuántos más hay', async () => {
    conVentas([venta({ estado: 'PendienteAutorizacion', motivoPendienteAutorizacion: 4 | 32 })])
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /A00418/ })
    expect(within(tarjeta).getByText(/ · Supera el tope de descuento del vendedor \(\+1\)$/)).toBeTruthy()
  })

  it('una venta anulada dice el motivo de anulación al lado de la hora (9B prioridad 3)', async () => {
    conVentas([venta({ estado: 'Anulada', fechaEntrega: ahora.toISOString(), motivoAnulacion: 'Anulado por el cliente' })])
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /A00418/ })
    expect(within(tarjeta).getByText(/ · Anulado por el cliente$/)).toBeTruthy()
    expect(within(tarjeta).queryByText(/Entrega/)).toBeNull()
  })

  it('con un servidor anterior (sin esos campos) la tarjeta muestra solo la hora', async () => {
    conVentas([venta({ estado: 'PendienteAutorizacion' })])
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /A00418/ })
    expect(within(tarjeta).getByText(/^\d{2}:\d{2}$/)).toBeTruthy()
  })
})

describe('lista de ventas nueva: total del filtro (GET /Ventas/resumen)', () => {
  const RESUMEN = '/api/v1/Ventas/resumen?'
  /** El resumen que contesta el servidor; el resto de las URLs, como en el beforeEach. */
  function conResumen(resumen: object) {
    const base = mockGet.getMockImplementation()!
    mockGet.mockImplementation((url: string) => (url.startsWith(RESUMEN) ? Promise.resolve(resumen) : base(url)))
  }
  function ultimoResumen(): URLSearchParams {
    const urls = mockGet.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith(RESUMEN))
    return new URLSearchParams(urls[urls.length - 1]!.split('?')[1])
  }
  /** Los filtros de una consulta, sin la paginación. */
  const filtros = (q: URLSearchParams) => { q.delete('pageNumber'); q.delete('pageSize'); q.sort(); return q.toString() }

  // forward-system #873: el resumen aplica tipo y estado y trae `cantidad`. En el servidor `cantidad`
  // es igual al totalCount de la lista (61); acá es otro número para ver de dónde sale M.
  const servidorNuevo = { totalVendido: 6860919, pendientes: 3, porAutorizar: 1, entregadas: 20, cantidad: 58 }
  /** Deja correr las respuestas ya resueltas (react-query avisa en un timeout). */
  const procesar = () => act(() => new Promise((r) => setTimeout(r, 50)))

  it.each(['light', 'dark'] as const)('la tarjeta de totales es neutra y plana (%s)', async (modo) => {
    useThemeStore.setState({ mode: modo })
    conResumen(servidorNuevo)
    pantalla()
    const c = themeColors[modo]
    expect(StyleSheet.flatten((await screen.findByTestId('totales-lista')).props.style)).toMatchObject({ backgroundColor: c.surface })
    expect(StyleSheet.flatten(screen.getByTestId('totales-lista').props.style).borderWidth).toBeUndefined()
    useThemeStore.setState({ mode: 'system' })
  })

  it('la tarjeta de totales dice lo vendido sin anuladas y cuántas esperan autorización', async () => {
    conResumen(servidorNuevo)
    pantalla()
    const tarjeta = await screen.findByTestId('totales-lista')
    expect(within(tarjeta).getByText('Vendido sin IVA · sin anuladas')).toBeTruthy()
    expect(within(tarjeta).getByText(formatImporte(6860919))).toBeTruthy()
    expect(within(tarjeta).getByText('1 por autorizar')).toBeTruthy()
  })

  it('en Pedidos suma el importe del servidor, pedido con los mismos filtros que la lista', async () => {
    conResumen(servidorNuevo)
    pantalla()
    expect(await screen.findByText('Mostrando 2 de 61')).toBeTruthy()
    expect(filtros(ultimoResumen())).toBe(filtros(ultimaConsulta()))
    await abrirFiltros()
    await userEvent.press(screen.getByRole('radio', { name: 'Entregado' }))
    await aplicarFiltros()
    await userEvent.type(screen.getByLabelText('Buscar'), 'luis')
    await waitFor(() => expect(ultimoResumen().get('searchTerm')).toBe('luis'))
    expect(ultimoResumen().get('estado')).toBe('Entregada')
    expect(ultimoResumen().get('tipoOperacion')).toBe('2')
    expect(filtros(ultimoResumen())).toBe(filtros(ultimaConsulta()))
  })

  it('en Presupuestos y con Anulado solo la cantidad: el importe del servidor es de pedidos no anulados', async () => {
    conResumen(servidorNuevo)
    pantalla()
    await screen.findByText('Mostrando 2 de 61')
    await abrirFiltros()
    await userEvent.press(screen.getByRole('radio', { name: 'Anulado' }))
    expect(await screen.findByText('Mostrando 2 de 61')).toBeTruthy()
    await userEvent.press(screen.getByRole('radio', { name: 'Todos' }))
    await screen.findByText('Mostrando 2 de 61')
    await aplicarFiltros()
    await userEvent.press(screen.getByRole('radio', { name: 'Presupuestos' }))
    await waitFor(() => expect(ultimoResumen().get('tipoOperacion')).toBe('1'))
    expect(await screen.findByText('Mostrando 2 de 61')).toBeTruthy()
    expect(screen.queryByText(/6\.860\.919/)).toBeNull()
  })

  it('en Presupuestos suma el importe de presupuestos del servidor (totalPresupuestado)', async () => {
    conResumen({ ...servidorNuevo, totalPresupuestado: 1250000 })
    pantalla()
    await screen.findByText('Mostrando 2 de 61')
    await userEvent.press(screen.getByRole('radio', { name: 'Presupuestos' }))
    expect(await screen.findByText('Mostrando 2 de 61')).toBeTruthy()
    await abrirFiltros()
    await userEvent.press(screen.getByRole('radio', { name: 'Anulado' }))
    expect(await screen.findByText('Mostrando 2 de 61')).toBeTruthy()
  })

  it('con el resumen listo y la lista cargando no hay contador (nada de "Mostrando 0 de M")', async () => {
    const base = mockGet.getMockImplementation()!
    mockGet.mockImplementation((url: string) => url.startsWith(RESUMEN) ? Promise.resolve(servidorNuevo)
      : url.startsWith('/api/v1/Ventas?') ? new Promise(() => {}) : base(url))
    pantalla()
    await waitFor(() => expect(mockGet.mock.calls.some(([u]) => String(u).startsWith(RESUMEN))).toBe(true))
    await procesar()
    expect(screen.queryByText(/Mostrando/)).toBeNull()
  })

  it('con el resumen listo y la lista con error no hay contador', async () => {
    const base = mockGet.getMockImplementation()!
    mockGet.mockImplementation((url: string) => url.startsWith(RESUMEN) ? Promise.resolve(servidorNuevo)
      : url.startsWith('/api/v1/Ventas?') ? Promise.reject(new Error('sin red')) : base(url))
    pantalla()
    expect(await screen.findByText(/No se pudieron cargar las ventas/)).toBeTruthy()
    await procesar()
    expect(screen.queryByText(/Mostrando/)).toBeNull()
  })

  it('con el servidor anterior a #873 (resumen sin cantidad) queda el contador de la lista, sin importe', async () => {
    // Ese resumen ignora tipo y estado: su total mezcla presupuestos y pedidos.
    conResumen({ totalVendido: 999999, pendientes: 3, porAutorizar: 1, entregadas: 20 })
    pantalla()
    await waitFor(() => expect(mockGet.mock.calls.some(([u]) => String(u).startsWith(RESUMEN))).toBe(true))
    expect(await screen.findByText('Mostrando 2 de 61')).toBeTruthy()
    await act(async () => {})
    expect(screen.queryByText(/999\.999/)).toBeNull()
  })
})

describe('lista de ventas nueva: borradores por dirección y total (forward-system #898)', () => {
  const borrador = (o: Record<string, unknown> = {}) => ({
    id: 'b1', version: 1, clienteId: 'c', clienteNombre: 'Almacén Luis SRL', depositoId: 'd',
    fechaModificacion: ahora.toISOString(), cantidadLineas: 3, ...o,
  })
  async function conBorradores(items: unknown[]) {
    mockGet.mockImplementation((url: string) => Promise.resolve(url.includes('borradores/mios') ? items : pagina([], 0)))
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
  }

  it('servidor nuevo: la dirección identifica al cliente, la razón social va debajo y se ve el total', async () => {
    await conBorradores([borrador({ clienteDireccion: 'Brandsen 3314', totalAmount: 15250.5, totalCurrency: 'ARS' })])
    const tarjeta = await screen.findByRole('button', { name: /Brandsen 3314/ })
    expect(within(tarjeta).getByText('Brandsen 3314')).toBeTruthy()
    expect(within(tarjeta).getByText('Almacén Luis SRL')).toBeTruthy()
    expect(within(tarjeta).getByText('$ 15.250,50')).toBeTruthy()
    expect(within(tarjeta).getByText(/3 líneas · Guardado hoy/)).toBeTruthy()
  })

  it('servidor nuevo: un total en otra moneda lleva su código', async () => {
    await conBorradores([borrador({ clienteDireccion: 'Brandsen 3314', totalAmount: 80, totalCurrency: 'USD' })])
    expect(await screen.findByText('USD 80,00')).toBeTruthy()
  })

  it('servidor nuevo: un cliente sin dirección queda con la razón social sola, y el total igual', async () => {
    await conBorradores([borrador({ clienteDireccion: null, totalAmount: 0, totalCurrency: 'ARS' }), borrador({ id: 'b2', clienteDireccion: '  ', clienteNombre: 'Kiosco Ana', totalAmount: 1200, totalCurrency: 'ARS' })])
    const sinDireccion = await screen.findByRole('button', { name: /Almacén Luis SRL/ })
    expect(within(sinDireccion).getAllByText('Almacén Luis SRL')).toHaveLength(1)
    expect(within(sinDireccion).getByText('$ 0,00')).toBeTruthy()
    const vacia = screen.getByRole('button', { name: /Kiosco Ana/ })
    expect(within(vacia).getAllByText('Kiosco Ana')).toHaveLength(1)
    expect(within(vacia).getByText('$ 1.200,00')).toBeTruthy()
  })

  it('servidor anterior (sin dirección ni total): la tarjeta queda como siempre, sin importe', async () => {
    await conBorradores([borrador()])
    const tarjeta = await screen.findByRole('button', { name: /Almacén Luis SRL/ })
    expect(within(tarjeta).getByText('Almacén Luis SRL')).toBeTruthy()
    expect(within(tarjeta).getByText(/3 líneas · Guardado hoy/)).toBeTruthy()
    expect(within(tarjeta).queryByText(/\$|USD/)).toBeNull()
  })

  it('tocar un borrador con dirección la usa para preguntar cómo seguirlo', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botones) => botones?.find((b) => b.text === 'Como presupuesto')?.onPress?.())
    await conBorradores([borrador({ clienteDireccion: 'Brandsen 3314', totalAmount: 100, totalCurrency: 'ARS' })])
    await userEvent.press(await screen.findByRole('button', { name: /Brandsen 3314/ }))
    expect(alerta).toHaveBeenCalledWith('Retomar borrador', 'Brandsen 3314', expect.any(Array))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/nueva?borrador=b1&tipo=Presupuesto')
    alerta.mockRestore()
  })
})

describe('lista de ventas nueva: el borrador recuerda si era pedido o presupuesto (forward-system #883)', () => {
  it.each(['Pedido', 'Presupuesto'] as const)('servidor nuevo: un borrador de %s se retoma como tal, sin preguntar', async (tipo) => {
    const alerta = jest.spyOn(Alert, 'alert')
    mockGet.mockImplementation((url: string) => Promise.resolve(url.includes('borradores/mios')
      ? [{ id: 'b1', version: 1, clienteId: 'c', clienteNombre: 'Almacén Luis', depositoId: 'd', fechaModificacion: ahora.toISOString(), cantidadLineas: 3, tipoOperacion: tipo }]
      : pagina([], 0)))
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    await userEvent.press(await screen.findByRole('button', { name: /Almacén Luis/ }))
    expect(alerta).not.toHaveBeenCalled()
    expect(mockPush).toHaveBeenCalledWith(`/(tabs)/ventas/nueva?borrador=b1&tipo=${tipo}`)
    alerta.mockRestore()
  })
})

describe('lista de ventas nueva: botón "Nueva venta" (S1)', () => {
  const conPermiso = (canCreate: boolean) =>
    useAuthStore.setState({ user: { id: 'u', roles: ['Vendedor'], permissions: [{ module: 'MOD_VENTAS', canRead: true, canCreate }] } as never })

  it('en teléfono la lista ya no trae el botón flotante: la venta nueva sale del botón central de la barra', async () => {
    conPermiso(true)
    pantalla(390)
    await screen.findByText('Mostrando 2 de 61')
    expect(screen.queryByRole('button', { name: 'Nueva venta' })).toBeNull()
  })

  it('en tablet (sin barra inferior) el botón sigue en la lista y abre ventas/nueva', async () => {
    conPermiso(true)
    mockPush.mockReset()
    pantalla(1194)
    await screen.findByText('Mostrando 2 de 61')
    expect(screen.getAllByRole('button', { name: 'Nueva venta' })).toHaveLength(1)
    await userEvent.press(screen.getByRole('button', { name: 'Nueva venta' }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/nueva', { dangerouslySingular: true })
  })

  it('MV-20: en tablet apaisada, con una venta abierta en el panel, el botón queda en la lista (no tapa el detalle)', async () => {
    conPermiso(true)
    pantalla(1194)
    await screen.findByText('Mostrando 2 de 61')
    expect(screen.getAllByRole('button', { name: 'Nueva venta' })).toHaveLength(1)
    await userEvent.press(screen.getByRole('button', { name: /A00418/ }))
    expect(screen.getAllByRole('button', { name: 'Nueva venta' })).toHaveLength(1)
  })

  it.each([768, 1194])('on a %s wide tablet the action sits at the top beside the title and floats over no row', async (ancho) => {
    conPermiso(true)
    pantalla(ancho)
    await screen.findByText('Mostrando 2 de 61')
    const header = within(screen.getByTestId('topbar-accion'))
    expect(screen.getByRole('header', { name: 'Ventas' })).toBeTruthy()
    expect(StyleSheet.flatten(header.getByRole('button', { name: 'Nueva venta' }).props.style).position).toBe('relative')
  })

  it('on a phone the title stays alone', async () => {
    conPermiso(true)
    pantalla(390)
    await screen.findByText('Mostrando 2 de 61')
    expect(screen.queryByTestId('topbar-accion')).toBeNull()
    expect(screen.getByRole('header', { name: 'Ventas' })).toBeTruthy()
  })

  it('sin permiso de crear ventas no hay botón', async () => {
    conPermiso(false)
    pantalla()
    await screen.findByText('Mostrando 2 de 61')
    expect(screen.queryByRole('button', { name: 'Nueva venta' })).toBeNull()
  })
})

describe('lista de ventas nueva: saldo y entrega en la tarjeta (MV-2, MV-5)', () => {
  function conVentas(items: unknown[]) {
    mockGet.mockImplementation((url: string) => Promise.resolve(url.includes('borradores/mios') ? [] : pagina(items, items.length)))
  }

  it('MV-2: una venta con saldo pendiente lo dice en la tarjeta', async () => {
    conVentas([venta({ saldo: 50000 })])
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /A00418/ })
    expect(within(tarjeta).getByText(/Saldo \$ 50\.000,00/).props.numberOfLines).toBeUndefined()
  })

  it('MV-2: sin saldo, o con la venta anulada, no hay línea de saldo', async () => {
    conVentas([venta({ saldo: 0 }), venta({ id: 'v2', codigoPedido: 'A00419', estado: 'Anulada', saldo: 9000 })])
    pantalla()
    await screen.findByRole('button', { name: /A00418/ })
    expect(screen.queryByText(/Saldo/)).toBeNull()
  })

  it('MV-5: una venta entregada no dice "Entrega mañana"', async () => {
    conVentas([venta({ estado: 'Entregada', fechaEntrega: addDays(ahora, 1).toISOString() })])
    pantalla()
    const tarjeta = await screen.findByRole('button', { name: /A00418/ })
    expect(within(tarjeta).queryByText(/Entrega (hoy|mañana)/)).toBeNull()
  })
})

describe('lista de ventas nueva: estados de pantalla', () => {
  const llamadasALaLista = () => mockGet.mock.calls.filter(([u]) => String(u).startsWith('/api/v1/Ventas?')).length
  /** La lista de ventas contesta `lista`; los borradores y el resumen, `otros`. */
  function conLista(lista: () => Promise<unknown>, borradores: () => Promise<unknown> = () => Promise.resolve([])) {
    mockGet.mockImplementation((url: string) => url.startsWith('/api/v1/Ventas?') ? lista()
      : url.includes('borradores/mios') ? borradores() : Promise.resolve({}))
  }

  it('mientras carga muestra los esqueletos de las filas', async () => {
    conLista(() => new Promise(() => {}))
    pantalla()
    expect(await screen.findByLabelText('Cargando')).toBeTruthy()
    expect(screen.getAllByTestId('esqueleto-fila')).toHaveLength(2)
  })

  it('sin ventas muestra el estado vacío con su texto', async () => {
    conLista(() => Promise.resolve(pagina([], 0)))
    pantalla()
    expect(await screen.findByRole('header', { name: 'No hay ventas con estos filtros.' })).toBeTruthy()
    expect(screen.queryByLabelText('Cargando')).toBeNull()
  })

  it('con error del servidor avisa y Reintentar vuelve a pedir la lista', async () => {
    conLista(() => Promise.reject(new Error('boom')))
    pantalla()
    expect(await screen.findByText('No se pudieron cargar las ventas.')).toBeTruthy()
    const antes = llamadasALaLista()
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(llamadasALaLista()).toBeGreaterThan(antes))
  })

  it('sin red y sin ventas muestra la pantalla de sin conexión; Reintentar vuelve a pedir', async () => {
    conLista(() => Promise.reject(new TypeError('Network request failed')))
    pantalla()
    expect(await screen.findByRole('header', { name: 'No pudimos cargar las ventas' })).toBeTruthy()
    expect(screen.getByText('Parece que no hay señal. Probá de nuevo en un rato.')).toBeTruthy()
    const antes = llamadasALaLista()
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(llamadasALaLista()).toBeGreaterThan(antes))
  })

  describe('sin red y sin nada guardado (la consulta queda en pausa, sin error)', () => {
    beforeEach(() => { onlineManager.setOnline(false) })
    // Volver a estar en línea despierta las consultas en pausa: primero se desmonta la pantalla.
    afterEach(() => { cleanup(); onlineManager.setOnline(true) })

    it('ventas: muestra la pantalla de sin conexión con Reintentar, no el vacío', async () => {
      conLista(() => Promise.resolve(pagina([], 0)))
      pantalla()
      expect(await screen.findByRole('header', { name: 'No pudimos cargar las ventas' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
      expect(screen.queryByRole('header', { name: 'No hay ventas con estos filtros.' })).toBeNull()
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

  it('Borradores: esqueletos mientras carga', async () => {
    conLista(() => Promise.resolve(pagina([], 0)), () => new Promise(() => {}))
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(await screen.findByLabelText('Cargando')).toBeTruthy()
  })

  it('Borradores: vacío con su texto', async () => {
    conLista(() => Promise.resolve(pagina([], 0)))
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(await screen.findByRole('header', { name: 'No tenés borradores.' })).toBeTruthy()
  })

  it('Borradores: con error avisa y Reintentar los vuelve a pedir', async () => {
    conLista(() => Promise.resolve(pagina([], 0)), () => Promise.reject(new Error('boom')))
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(await screen.findByText('No se pudieron cargar los borradores.')).toBeTruthy()
    const antes = mockGet.mock.calls.filter(([u]) => String(u).includes('borradores/mios')).length
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(mockGet.mock.calls.filter(([u]) => String(u).includes('borradores/mios')).length).toBeGreaterThan(antes))
  })

  it('Borradores: sin red muestra la pantalla de sin conexión', async () => {
    conLista(() => Promise.resolve(pagina([], 0)), () => Promise.reject(new TypeError('Network request failed')))
    pantalla()
    await userEvent.press(screen.getByRole('radio', { name: 'Borradores' }))
    expect(await screen.findByRole('header', { name: 'No pudimos cargar los borradores' })).toBeTruthy()
  })
})

describe.each(TEMAS)('lista de ventas nueva: una fila de filtros y la hoja "Filtros" (MV-08, %s)', (tema) => {
  beforeEach(() => conTema(tema))
  const botonFiltros = () => screen.getByRole('button', { name: /^Filtros/ })

  it.each([390, 820])('con %s px de ancho la lista tiene una sola fila: buscador y "Filtros"; período y estado no están a la vista', async (ancho) => {
    pantalla(ancho)
    await screen.findByText('Mostrando 2 de 61')
    expect(screen.getByLabelText('Buscar')).toBeTruthy()
    expect(botonFiltros()).toBeTruthy()
    expect(screen.queryByRole('radio', { name: 'Por autorizar' })).toBeNull()
    expect(screen.queryByRole('button', { name: '7 días' })).toBeNull()
  })

  it('el botón cuenta los filtros activos: sin filtros dice "Filtros"; con estado y período, "Filtros (2)"', async () => {
    pantalla()
    await screen.findByText('Mostrando 2 de 61')
    // Abre en los últimos 30 días y todos los estados: ninguno activo.
    expect(within(botonFiltros()).getByText('Filtros')).toBeTruthy()
    await userEvent.press(botonFiltros())
    await userEvent.press(screen.getByRole('radio', { name: 'Anulado' }))
    expect(screen.getByRole('button', { name: 'Filtros, 1 activo' })).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: '7 días' }))
    expect(screen.getByRole('button', { name: 'Filtros, 2 activos' })).toBeTruthy()
    expect(screen.getByText('Filtros (2)')).toBeTruthy()
  })

  it('elegir un filtro en la hoja filtra la lista como antes (al servidor) y "Aplicar" la cierra', async () => {
    pantalla()
    await screen.findByText('Mostrando 2 de 61')
    await userEvent.press(botonFiltros())
    expect(screen.getByLabelText('Filtros de ventas')).toBeTruthy()
    await userEvent.press(screen.getByRole('radio', { name: 'Entregado' }))
    await waitFor(() => expect(ultimaConsulta().get('estado')).toBe('Entregada'))
    await userEvent.press(screen.getByRole('button', { name: 'Todo' }))
    await waitFor(() => expect(ultimaConsulta().get('fechaDesde')).toBeNull())
    await userEvent.press(screen.getByRole('button', { name: 'Aplicar' }))
    expect(screen.queryByLabelText('Filtros de ventas')).toBeNull()
    expect(ultimaConsulta().get('estado')).toBe('Entregada')
    expect(screen.getByText('Filtros (2)')).toBeTruthy()
  })

  it('"Limpiar" vuelve a todos los estados y 30 días, y el contador se apaga', async () => {
    pantalla()
    await screen.findByText('Mostrando 2 de 61')
    await userEvent.press(botonFiltros())
    await userEvent.press(screen.getByRole('radio', { name: 'Anulado' }))
    await userEvent.press(screen.getByRole('button', { name: 'Todo' }))
    await waitFor(() => expect(ultimaConsulta().get('estado')).toBe('Anulada'))
    await userEvent.press(screen.getByRole('button', { name: 'Limpiar' }))
    // La consulta de los últimos 30 días y todos los estados ya estaba en la caché: no hace falta pedirla de nuevo.
    expect(screen.getByRole('radio', { name: 'Todos' })).toBeSelected()
    expect(screen.getByRole('button', { name: '30 días' })).toBeSelected()
    expect(screen.getByRole('button', { name: 'Limpiar' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeTruthy()
    expect(await screen.findByText('Mostrando 2 de 61')).toBeTruthy()
  })

  it('el buscador queda en la fila y no cuenta como filtro de la hoja', async () => {
    pantalla()
    await screen.findByText('Mostrando 2 de 61')
    await userEvent.type(screen.getByLabelText('Buscar'), 'luis')
    await waitFor(() => expect(ultimaConsulta().get('searchTerm')).toBe('luis'))
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeTruthy()
  })
})
