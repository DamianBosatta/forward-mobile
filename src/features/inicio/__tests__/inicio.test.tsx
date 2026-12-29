import React from 'react'
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen, userEvent, within } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useAnularVenta, useAutorizarVenta, ventasKeys } from '@/libs/api-client/ventas'
import { useCreateCompra } from '@/libs/api-client/compras'
import { crearQueryClient } from '@/core/query/queryClient'
import { InicioScreen } from '../components/InicioScreen'
import { FORM_MAX_WIDTH } from '@/core/ui/fw'

const mockGet = jest.fn()
const mockEscribir = jest.fn((_url: string) => Promise.resolve({}))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: {
    get: (url: string, opciones?: unknown) => (opciones === undefined ? mockGet(url) : mockGet(url, opciones)),
    post: (url: string) => mockEscribir(url),
    delete: (url: string) => mockEscribir(url),
  },
}))
const { ApiError } = jest.requireActual('@/core/api/client')

const mockPush = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useNavigation: () => ({ dispatch: jest.fn() }),
}))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() }, useNavigation: () => ({ dispatch: jest.fn() }) }))

const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho(), height: 800, isTablet: mockAncho() >= 600, isSmall: false, isMedium: true, isLarge: false, scale: (n: number) => n }),
}))

const VENTA_HOY = {
  id: 'v1',
  codigoPedido: 'A00418',
  vendedorNombre: 'Emanuel Parraquini',
  direccionCliente: 'Juan B. Justo 6376',
  displayNameCliente: 'Carlos',
  nombreFantasiaCliente: 'Carlos',
  fecha: '2026-10-07T13:03:00Z',
  estado: 'Confirmada',
  tipoOperacion: 2,
  totalAmount: 214560,
}

type Respuestas = Partial<Record<'resumen' | 'presupuestos' | 'pedidos' | 'porAutorizar' | 'compras' | 'hoy' | 'deudas' | 'dashboard' | 'otro', unknown>>

/**
 * Responde según la URL, como el servidor. Un Error = la llamada falla con ese error. Sin `resumen`
 * es el servidor viejo: GET /Inicio/resumen da 404. Cualquier otra clave ausente = la llamada falla.
 */
function servidor(r: Respuestas) {
  mockGet.mockImplementation((url: string) => {
    const clave = url.includes('deudas/resumen') ? 'deudas'
      : url.includes('Dashboard/summary') ? 'dashboard'
      : url.includes('Inicio/resumen') ? 'resumen'
      : url.includes('pendientes-autorizacion') ? 'porAutorizar'
      : url.includes('Compras/resumen') ? 'compras'
      : url.includes('fechaDesde') ? 'hoy'
      : url.includes('tipoOperacion=1') ? 'presupuestos'
      : url.includes('tipoOperacion=2') ? 'pedidos'
      : 'otro'
    const valor = (r as Record<string, unknown>)[clave]
    if (valor instanceof Error) return Promise.reject(valor)
    if (valor !== undefined) return Promise.resolve(valor)
    return Promise.reject(clave === 'resumen' ? new ApiError(404, 'El recurso solicitado no existe.') : new Error(`sin respuesta: ${url}`))
  })
}

// Importes como los escribe formatImporte: sin centavos y con espacio duro tras el signo.
const ars = (cifra: string) => `$\u00A0${cifra}`
const usd = (cifra: string) => `USD\u00A0${cifra}`
const importe = (total: number, moneda = 'ARS') => ({ moneda, total })
const pendiente = (cantidad: number, ...importes: { moneda: string; total: number }[]) => ({ cantidad, importes })
/** InicioResumenDto de alguien con los dos módulos y CAP_AUTORIZAR_VENTA. */
const RESUMEN = {
  ventas: {
    presupuestosPendientes: pendiente(12, importe(1284300)),
    pedidosConfirmados: pendiente(5, importe(940120), importe(1200, 'USD')),
    porAutorizar: pendiente(1, importe(80000)),
  },
  compras: { notasPedido: pendiente(3, importe(358777)), porRecibir: pendiente(2) },
  autorizacionesPendientes: pendiente(2, importe(302750)),
}
const pedidosDelResumen = () => mockGet.mock.calls.filter(([u]) => String(u).includes('Inicio/resumen')).length

const pagina = (totalCount: number, items: unknown[] = [{ id: 'x' }]) => ({ items, totalCount, page: 1, pageSize: 1, totalPages: totalCount, hasNextPage: totalCount > 1 })

function conPermisos(...modulos: string[]) {
  useAuthStore.setState({
    user: { id: 'u1', username: 'emanuel', nombre: 'Emanuel', apellido: 'Parraquini', roles: [], permissions: modulos.map((module) => ({ module, canRead: true })) },
  } as never)
}

/** Inicio con el QueryClient de la app (sin reintentos, salvo que se pase otro). */
function pintar(qc: QueryClient = crearQueryClient({ retry: false })) {
  const r = render(
    <QueryClientProvider client={qc}>
      <InicioScreen />
    </QueryClientProvider>,
  )
  return { qc, desmontar: r.unmount }
}

/**
 * Una mutación real de la app, con el mismo QueryClient que Inicio. Se monta antes que Inicio:
 * `screen` apunta a lo último que se pintó. Si el servidor la rechaza, el rechazo se ignora acá.
 */
function mutacion(qc: QueryClient, usar: () => { mutateAsync: (v: never) => Promise<unknown> }, variables: unknown) {
  const { result } = renderHook(usar, {
    wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>,
  })
  return () => act(async () => { await result.current.mutateAsync(variables as never).catch(() => undefined) })
}

const flat = (el: { props: { style?: unknown } }): ViewStyle => StyleSheet.flatten(el.props.style as StyleProp<ViewStyle>) ?? {}

beforeEach(() => {
  jest.clearAllMocks()
  mockAncho.mockReturnValue(390)
})

describe('Inicio: ola B (ventas del día y deuda vencida)', () => {
  it('ventas del día sale de /Dashboard/summary.salesToday y la deuda vencida de /deudas/resumen', async () => {
    conPermisos('MOD_VENTAS', 'MOD_PAGOS')
    servidor({ resumen: RESUMEN, hoy: pagina(3, []), dashboard: { salesToday: 1284500 }, deudas: { clientesConDeuda: 7, totalDeudaClientes: 100, totalDeudaVencidaClientes: 2500000, proveedoresConDeuda: 0, totalDeudaProveedores: 0 } })
    pintar()
    expect(await screen.findByLabelText(`Ventas del día: ${ars("1.284.500,00")}, 3 ventas`)).toBeTruthy()
    expect(await screen.findByText('7 clientes te deben')).toBeTruthy()
    expect(screen.getByTestId('deudores-vencido').props.children).toContain(ars('2.500.000,00'))
  })

  it('si salesToday viene null (sin dato) muestra "—"', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []), dashboard: { salesToday: null } })
    pintar()
    expect(await screen.findByLabelText('Ventas del día: —')).toBeTruthy()
  })
})

describe('Inicio: barra con el logo FWD (propuesta de Inicio)', () => {
  it('la barra de Inicio muestra la marca FWD', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []), dashboard: { salesToday: null } })
    pintar()
    expect(await screen.findByLabelText('Ventas del día: —')).toBeTruthy()
    expect(screen.getByTestId('logo-fwd', { includeHiddenElements: true })).toBeTruthy()
  })
})

describe('Inicio: me deben y debo salen de /deudas/resumen (MOD_PAGOS:Read)', () => {
  const DEUDAS = { clientesConDeuda: 7, totalDeudaClientes: 48920300, proveedoresConDeuda: 2, totalDeudaProveedores: 21150000 }

  it('con MOD_PAGOS:Read muestra lo que deben los clientes y lo que se debe a proveedores', async () => {
    conPermisos('MOD_VENTAS', 'MOD_PAGOS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []), deudas: DEUDAS })
    pintar()

    expect(await screen.findByLabelText(/^Deudores/)).toBeTruthy()
    // MB-4: lo que deben los clientes se dice una sola vez, en la tarjeta Deudores.
    expect(screen.queryByLabelText(/^Me deben los clientes/)).toBeNull()
    expect(screen.getByLabelText(`Debo a proveedores: ${ars('21.150.000,00')}`)).toBeTruthy()
  })

  it('sin MOD_PAGOS:Read no pide el resumen y muestra "—"', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []), deudas: DEUDAS })
    pintar()

    expect(await screen.findByLabelText('Debo a proveedores: —')).toBeTruthy()
    expect(screen.queryByLabelText(/^Me deben los clientes/)).toBeNull()
    expect(mockGet.mock.calls.some(([u]) => String(u).includes('deudas/resumen'))).toBe(false)
  })

  it('si el resumen falla muestra "—", nunca 0', async () => {
    conPermisos('MOD_VENTAS', 'MOD_PAGOS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []), deudas: new Error('boom') })
    pintar()

    expect(await screen.findByLabelText('Debo a proveedores: —')).toBeTruthy()
  })
})

describe('Inicio: botón de menú (MB-23)', () => {
  it('en teléfono la barra trae el botón de menú; en tablet el menú es fijo y no hay botón', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    const r = pintar()
    expect(await screen.findByRole('button', { name: 'Abrir menú' })).toBeTruthy()
    r.desmontar()

    mockAncho.mockReturnValue(1024)
    pintar()
    expect(await screen.findByRole('button', { name: 'Buscar' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Abrir menú' })).toBeNull()
  })
})

describe('Inicio: "Para resolver" solo lo que hay que resolver (MB-5)', () => {
  it('una fila en cero no se muestra, ni "por autorizar" ni "compras por recibir"', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'CAP_AUTORIZAR_VENTA')
    servidor({ resumen: { ...RESUMEN, ventas: { ...RESUMEN.ventas, porAutorizar: pendiente(0) }, autorizacionesPendientes: pendiente(0), compras: { ...RESUMEN.compras, porRecibir: pendiente(3) } }, hoy: pagina(0, []) })
    pintar()

    expect(await screen.findByLabelText('3 compras por recibir. Confirmadas, sin recepción')).toBeTruthy()
    expect(screen.queryByLabelText(/^0 pedidos/)).toBeNull()
  })

  it('si nada hay que resolver no se dibuja la sección', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'CAP_AUTORIZAR_VENTA')
    servidor({ resumen: { ...RESUMEN, ventas: { ...RESUMEN.ventas, porAutorizar: pendiente(0) }, autorizacionesPendientes: pendiente(0), compras: { ...RESUMEN.compras, porRecibir: pendiente(0) } }, hoy: pagina(0, []) })
    pintar()

    await screen.findByLabelText(/^Ventas del día/)
    expect(screen.queryByTestId('para-resolver')).toBeNull()
    expect(screen.queryByText('Para resolver')).toBeNull()
  })
})

describe('Inicio: acción Buscar (bloque 12, R14)', () => {
  it('la barra ofrece Buscar, que abre la búsqueda', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    pintar()

    await userEvent.press(screen.getByRole('button', { name: 'Buscar' }))
    expect(mockPush).toHaveBeenCalledWith('/buscar')
  })

  it('la campana de Avisos va en la barra, después de Buscar, y abre la bandeja', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    pintar()

    const nombres = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)
    expect(nombres.indexOf('Buscar')).toBeGreaterThanOrEqual(0)
    expect(nombres.findIndex((n) => /^Avisos/.test(n ?? ''))).toBeGreaterThan(nombres.indexOf('Buscar'))
    await userEvent.press(screen.getByRole('button', { name: /^Avisos/ }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/avisos')
  })
})

describe('Inicio: "Ver todo" de lo reciente', () => {
  it('quien entra a Ventas lo ve y abre la lista', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    pintar()

    await userEvent.press(await screen.findByRole('link', { name: 'Ver todo' }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas')
  })

  it('el chofer lee ventas (el pedido de su parada) pero Ventas lo bloquea: no se le ofrece un enlace muerto', async () => {
    conPermisos('MOD_VIAJES', 'MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    pintar()

    expect(await screen.findByText('Reciente · Hoy')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Ver todo' })).toBeNull()
  })
})

describe('Inicio: el cuadro "Rutas activas"', () => {
  it('con MOD_VIAJES abre la lista de hojas de ruta; sin MOD_VIAJES no es un botón', async () => {
    conPermisos('MOD_VENTAS', 'MOD_VIAJES')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    pintar()
    await userEvent.press(await screen.findByRole('button', { name: /^Rutas activas/ }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/logistica/hojas')
  })

  it('sin MOD_VIAJES el cuadro no es un botón', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    pintar()
    expect(await screen.findByLabelText(/^Rutas activas/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Rutas activas/ })).toBeNull()
  })
})

describe('Inicio: resumen en una llamada (GET /Inicio/resumen)', () => {
  it('"Por autorizar" y "Por recibir" salen una sola vez, en "Para resolver", y no hay tarjetas Ventas/Compras (lámina inicio-general)', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'CAP_AUTORIZAR_VENTA')
    servidor({ resumen: { ...RESUMEN, compras: { ...RESUMEN.compras, porRecibir: pendiente(3) } }, hoy: pagina(0, []) })
    pintar()

    // Con la capacidad, "Por autorizar" es la bandeja de todos, no las propias.
    expect(await screen.findByLabelText('2 pedidos por autorizar. Bandeja de autorizaciones')).toBeTruthy()
    expect(screen.getAllByLabelText(/por autorizar/)).toHaveLength(1)
    expect(screen.getByLabelText('3 compras por recibir. Confirmadas, sin recepción')).toBeTruthy()
    expect(screen.getAllByLabelText(/por recibir/)).toHaveLength(1)
    expect(screen.queryByTestId('inicio-pendientes')).toBeNull()
    expect(screen.queryByLabelText('Ventas pendientes')).toBeNull()
    expect(screen.queryByLabelText('Compras pendientes')).toBeNull()
    // Todo sale de una sola llamada: ni listas para contar, ni la bandeja, ni el resumen de compras.
    expect(mockGet.mock.calls.map(([u]) => String(u)).filter((u) => !u.includes('fechaDesde') && !u.includes('Dashboard/summary'))).toEqual(['/api/v1/Inicio/resumen'])
  })

  it('una sección que el servidor manda en null no se muestra, aunque el teléfono crea tener el módulo', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'CAP_AUTORIZAR_VENTA')
    servidor({ resumen: { ventas: null, compras: RESUMEN.compras, autorizacionesPendientes: null }, hoy: pagina(0, []) })
    pintar()

    expect(await screen.findByLabelText('2 compras por recibir. Confirmadas, sin recepción')).toBeTruthy()
    expect(screen.queryByLabelText(/por autorizar/)).toBeNull()
  })

  it('vendedor sin CAP_AUTORIZAR_VENTA: ve las suyas como "Esperando autorización" y la fila lleva a Ventas filtrada por ese estado', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: { ventas: RESUMEN.ventas, compras: null, autorizacionesPendientes: null }, hoy: pagina(0, []) })
    pintar()

    const fila = await screen.findByLabelText('1 pedido esperando autorización. Tus ventas esperando el OK')
    expect(screen.getAllByLabelText(/esperando autorización/)).toHaveLength(1)
    expect(screen.queryByLabelText(/por autorizar/)).toBeNull()
    expect(screen.queryByLabelText(/por recibir/)).toBeNull()
    await userEvent.setup().press(fila)
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/ventas?tipo=pedidos&estado=PendienteAutorizacion')
  })

  it('usuario desactivado (403): muestra el motivo en lugar de los pendientes, sin reintentar ni caer a las llamadas viejas', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'CAP_AUTORIZAR_VENTA')
    servidor({ resumen: new ApiError(403, 'El usuario está desactivado.'), hoy: pagina(0, []) })
    pintar(crearQueryClient()) // con los reintentos de la app: un 403 no cambia al reintentar

    expect(await screen.findByText(/El usuario está desactivado\./, {}, { timeout: 500 })).toBeTruthy()
    expect(pedidosDelResumen()).toBe(1)
    expect(screen.queryByTestId('para-resolver')).toBeNull()
    expect(mockGet.mock.calls.some(([u]) => /tipoOperacion|Compras\/resumen|pendientes-autorizacion/.test(String(u)))).toBe(false)
  })

  it('si el resumen falla por otra cosa muestra el error con "Reintentar", no filas en "—"', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS')
    servidor({ resumen: new ApiError(500, 'Error interno del servidor. Intentá más tarde.'), hoy: pagina(0, []) })
    pintar()

    expect(await screen.findByText('No se pudieron cargar los pendientes', {}, { timeout: 3000 })).toBeTruthy()
    expect(screen.queryByTestId('para-resolver')).toBeNull()

    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    await userEvent.setup().press(screen.getByRole('button', { name: 'Reintentar pendientes' }))
    expect(await screen.findByLabelText('2 compras por recibir. Confirmadas, sin recepción')).toBeTruthy()
    expect(screen.queryByText('No se pudieron cargar los pendientes')).toBeNull()
  })

  it('mientras llega el resumen no muestra números viejos de las llamadas de respaldo ni filas sin dato', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'CAP_AUTORIZAR_VENTA')
    mockGet.mockImplementation((url: string) =>
      url.includes('Inicio/resumen') ? new Promise(() => {}) : Promise.resolve(pagina(0, [])))
    const qc = crearQueryClient({ retry: false })
    // Lo que quedó en caché de cuando el servidor no tenía /Inicio/resumen.
    qc.setQueryData([...ventasKeys.all, 'pendientes-autorizacion'], [{ id: 'a' }])
    pintar(qc)

    await screen.findByText('Todavía no hay ventas hoy.')
    expect(screen.queryByTestId('para-resolver')).toBeNull()
  })
})

describe('Inicio: cualquier mutación vuelve a pedir el resumen', () => {
  const RECIBIR_5 = { ...RESUMEN, compras: { ...RESUMEN.compras, porRecibir: pendiente(5) } }
  const POR_AUTORIZAR_4 = { ...RESUMEN, autorizacionesPendientes: pendiente(4, importe(400000)) }
  const casos = [
    ['crear una compra', useCreateCompra, { proveedorId: 'p1', depositoId: 'd1', detalles: [] }, RECIBIR_5, '5 compras por recibir. Confirmadas, sin recepción'],
    ['anular una venta', useAnularVenta, { id: 'v1', version: 1, motivoAnulacion: 'Error de carga' }, POR_AUTORIZAR_4, '4 pedidos por autorizar. Bandeja de autorizaciones'],
  ] as const

  it.each(casos)('%s con Inicio en pantalla', async (_, usar, variables, despues, fila) => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    const qc = crearQueryClient({ retry: false })
    const mutar = mutacion(qc, usar, variables)
    pintar(qc)
    await screen.findByLabelText('2 compras por recibir. Confirmadas, sin recepción')

    servidor({ resumen: despues, hoy: pagina(0, []) })
    await mutar()
    expect(await screen.findByLabelText(fila)).toBeTruthy()
    expect(pedidosDelResumen()).toBe(2)
  })

  it('un 409 al autorizar (la venta cambió) también vuelve a pedir "Por autorizar"', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'CAP_AUTORIZAR_VENTA')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    const qc = crearQueryClient({ retry: false })
    const autorizar = mutacion(qc, useAutorizarVenta, { id: 'v1', version: 1 })
    pintar(qc)
    await screen.findByLabelText('2 pedidos por autorizar. Bandeja de autorizaciones')

    servidor({ resumen: { ...RESUMEN, autorizacionesPendientes: pendiente(1, importe(150000)) }, hoy: pagina(0, []) })
    mockEscribir.mockRejectedValueOnce(new ApiError(409, 'La venta fue modificada por otro usuario.'))
    await autorizar()
    expect(await screen.findByLabelText('1 pedido por autorizar. Bandeja de autorizaciones')).toBeTruthy()
  })

  it.each(casos)('%s con Inicio fuera de pantalla: al volver lo pide de nuevo', async (_, usar, variables, despues, fila) => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    const qc = crearQueryClient({ retry: false })
    const mutar = mutacion(qc, usar, variables)
    const { desmontar } = pintar(qc)
    await screen.findByLabelText('2 compras por recibir. Confirmadas, sin recepción')
    desmontar()

    servidor({ resumen: despues, hoy: pagina(0, []) })
    await mutar()
    pintar(qc)
    expect(await screen.findByLabelText(fila)).toBeTruthy()
    expect(pedidosDelResumen()).toBe(2)
  })
})

describe('Inicio: servidor sin /Inicio/resumen (404), las cuatro llamadas de antes', () => {
  it('los números salen del totalCount y del resumen del servidor, no de las filas recibidas', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'CAP_AUTORIZAR_VENTA')
    servidor({
      presupuestos: pagina(12),
      pedidos: pagina(5),
      porAutorizar: [{ id: 'a' }, { id: 'b' }],
      compras: { totalComprado: 1, notasPedido: 3, confirmadas: 2, entregadas: 40, canceladas: 0, anuladas: 0 },
      hoy: pagina(0, []),
    })
    pintar()

    expect(await screen.findByLabelText('2 pedidos por autorizar. Bandeja de autorizaciones')).toBeTruthy()
    expect(await screen.findByLabelText('2 compras por recibir. Confirmadas, sin recepción')).toBeTruthy()
    expect(screen.getAllByLabelText(/por autorizar/)).toHaveLength(1)
    expect(screen.getAllByLabelText(/por recibir/)).toHaveLength(1)
    // Primero se pidió el resumen; con el 404 vino lo de antes, sin importes.
    expect(screen.queryByText(/\$/)).toBeNull()
    const urls = mockGet.mock.calls.map(([u]) => u as string)
    expect(urls[0]).toBe('/api/v1/Inicio/resumen')
    // El 404 del servidor viejo es esperado: no se registra como error (no va a Sentry en cada montaje).
    expect(mockGet).toHaveBeenCalledWith('/api/v1/Inicio/resumen', { estadosEsperados: [404] })
    // Los filtros que cuentan: Presupuesto+Pendiente y Pedido+Confirmada.
    expect(urls.some((u) => u.includes('tipoOperacion=1') && u.includes('estado=Pendiente'))).toBe(true)
    expect(urls.some((u) => u.includes('tipoOperacion=2') && u.includes('estado=Confirmada'))).toBe(true)
  })

  it('sin dato del servidor la fila no se muestra, nunca un 0', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS')
    servidor({ presupuestos: pagina(7), pedidos: pagina(1), hoy: pagina(0, []) }) // compras falla
    pintar()

    await screen.findByText('Todavía no hay ventas hoy.')
    expect(screen.queryByLabelText(/por recibir/)).toBeNull()
    expect(screen.queryByTestId('para-resolver')).toBeNull()
  })

  it('"Por autorizar" no aparece ni se pide sin CAP_AUTORIZAR_VENTA', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ presupuestos: pagina(1), pedidos: pagina(1), porAutorizar: [{ id: 'a' }], hoy: pagina(0, []) })
    pintar()

    await screen.findByText('Todavía no hay ventas hoy.')
    expect(screen.queryByLabelText(/por autorizar/)).toBeNull()
    expect(mockGet.mock.calls.some(([u]) => String(u).includes('pendientes-autorizacion'))).toBe(false)
    // Sin MOD_COMPRAS tampoco hay "Por recibir".
    expect(screen.queryByLabelText(/por recibir/)).toBeNull()
  })

  it('cada fila lleva a su lista ya filtrada por lo que cuenta', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'CAP_AUTORIZAR_VENTA')
    servidor({ presupuestos: pagina(1), pedidos: pagina(1), porAutorizar: [{ id: 'a' }], compras: { notasPedido: 1, confirmadas: 1 }, hoy: pagina(0, []) })
    pintar()
    const user = userEvent.setup()

    await user.press(await screen.findByLabelText('1 compra por recibir. Confirmadas, sin recepción'))
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/compras?estado=Confirmado')
    // Con la capacidad, la fila es la bandeja: va a Autorizaciones.
    await user.press(await screen.findByLabelText('1 pedido por autorizar. Bandeja de autorizaciones'))
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/autorizaciones')
  })
})

describe('Inicio: Reciente · Hoy', () => {
  // El servidor arma `displayNameCliente` con la dirección: el nombre sale de fantasía o razón social (MB-1).
  const VENTA_REAL = { ...VENTA_HOY, displayNameCliente: 'Juan B. Justo 6376', nombreFantasiaCliente: 'Kiosco Chela', razonSocialCliente: 'Chela SRL' }

  it('el subtítulo es el nombre del cliente y la dirección no se repite (MB-1)', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(1, [VENTA_REAL]) })
    pintar()

    const tarjeta = await screen.findByLabelText(/^Pedido A00418 · 10:03/)
    expect(within(tarjeta).getAllByText('Juan B. Justo 6376')).toHaveLength(1)
    expect(within(tarjeta).getByText('Kiosco Chela')).toBeTruthy()
  })

  it('un presupuesto dice su número', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(1, [{ ...VENTA_REAL, codigoPedido: null, codigoPresupuesto: 'P-00003', tipoOperacion: 1, estado: 'Pendiente' }]) })
    pintar()
    expect(await screen.findByLabelText(/^Presupuesto P-00003 · 10:03/)).toBeTruthy()
  })

  it('MB-25: el chip de estado queda alineado al borde derecho del importe', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(1, [VENTA_REAL]) })
    pintar()

    const tarjeta = await screen.findByLabelText(/^Pedido A00418 · 10:03/)
    expect(flat(within(tarjeta).getByTestId('estado-venta')).alignSelf).toBe('flex-end')
  })

  it('sin nombre de fantasía usa la razón social, y sin dirección el nombre pasa a ser el título (MB-1)', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(2, [
      { ...VENTA_REAL, id: 'v2', codigoPedido: 'A00419', nombreFantasiaCliente: null },
      { ...VENTA_REAL, id: 'v3', codigoPedido: 'A00420', direccionCliente: null },
    ]) })
    pintar()

    expect(within(await screen.findByLabelText(/^Pedido A00419/)).getByText('Chela SRL')).toBeTruthy()
    const sinDireccion = await screen.findByLabelText(/^Pedido A00420/)
    expect(within(sinDireccion).getByText('Kiosco Chela')).toBeTruthy()
    expect(within(sinDireccion).queryByText('Juan B. Justo 6376')).toBeNull()
  })

  it('usa la dirección como título y el nombre en su propia línea', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(1, [VENTA_HOY]) })
    pintar()

    const tarjeta = await screen.findByLabelText(/^Pedido A00418 · 10:03/)
    expect(within(tarjeta).getByText('Juan B. Justo 6376')).toBeTruthy()
    expect(within(tarjeta).getByText('Carlos')).toBeTruthy()
    expect(within(tarjeta).queryByText(/Juan B\. Justo 6376.*Carlos/)).toBeNull()
  })

  it('cada venta es una fila de una tarjeta: dirección, nombre, número y hora; importe y chip a la derecha', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(1, [VENTA_HOY]) })
    pintar()
    const fila = await screen.findByLabelText(/^Pedido A00418 · 10:03/)
    expect(within(fila).getByText('Pedido A00418 · 10:03')).toBeTruthy()
    expect(within(fila).getByText(ars('214.560,00'))).toBeTruthy()
    expect(within(fila).getByText('Confirmado')).toBeTruthy()
    expect(within(screen.getByTestId('inicio-recientes')).getAllByLabelText(/^Pedido A00418/)).toHaveLength(1)
    await userEvent.setup().press(fila)
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/ventas/v1')
  })

  it('si la consulta de hoy falla muestra un error con "Reintentar", no un día vacío', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN }) // hoy falla
    pintar()

    expect(await screen.findByText('No se pudieron cargar las ventas de hoy')).toBeTruthy()
    expect(screen.queryByText('Todavía no hay ventas hoy.')).toBeNull()

    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    const user = userEvent.setup()
    await user.press(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Todavía no hay ventas hoy.')).toBeTruthy()
    expect(screen.queryByText('No se pudieron cargar las ventas de hoy')).toBeNull()
  })

  it('un día vacío con éxito dice que no hay ventas', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    pintar()
    expect(await screen.findByText('Todavía no hay ventas hoy.')).toBeTruthy()
    expect(screen.queryByText('No se pudieron cargar las ventas de hoy')).toBeNull()
  })

  it('"hoy" es el día argentino aunque el teléfono esté en UTC (01:30Z = 10-10 en Argentina)', async () => {
    jest.useFakeTimers({ now: new Date('2026-10-11T01:30:00Z'), doNotFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'setImmediate', 'queueMicrotask', 'nextTick'] })
    try {
      conPermisos('MOD_VENTAS')
      servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
      pintar()
      await screen.findByText('Todavía no hay ventas hoy.')

      const url = mockGet.mock.calls.map(([u]) => String(u)).find((u) => u.includes('fechaDesde')) ?? ''
      expect(url).toContain('fechaDesde=2026-10-10')
      expect(url).toContain('fechaHasta=2026-10-10')
      // With a large system font the date wraps instead of being cut.
      expect(screen.getByText('Sábado 10 de octubre').props.numberOfLines).toBe(2)
    } finally {
      jest.useRealTimers()
    }
  })

  it('con la pantalla abierta al cruzar la medianoche argentina pasa al día siguiente y lo pide', async () => {
    jest.useFakeTimers({ now: new Date('2026-10-11T02:59:00Z'), doNotFake: ['setImmediate', 'queueMicrotask', 'nextTick'] }) // 23:59 ART del 10-10
    try {
      conPermisos('MOD_VENTAS')
      servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
      pintar()
      await jest.advanceTimersByTimeAsync(0)
      expect(screen.getByText('Sábado 10 de octubre')).toBeTruthy()

      await jest.advanceTimersByTimeAsync(61_000)
      await jest.advanceTimersByTimeAsync(100)

      expect(screen.getByText('Domingo 11 de octubre')).toBeTruthy()
      const urls = mockGet.mock.calls.map(([u]) => String(u))
      expect(urls.some((u) => u.includes('fechaDesde=2026-10-11') && u.includes('fechaHasta=2026-10-11'))).toBe(true)
    } finally {
      jest.useRealTimers()
    }
  })

  it('la hora de la tarjeta se muestra en hora argentina', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(1, [VENTA_HOY]) }) // 13:03Z
    pintar()
    const tarjeta = await screen.findByLabelText(/^Pedido A00418/)
    // La hora va con el número, como en la propuesta (frame 7).
    expect(within(tarjeta).getByText('Pedido A00418 · 10:03')).toBeTruthy()
  })
})

describe('Inicio: tablet', () => {
  it('con ancho ≥ 900 los pendientes siguen saliendo una sola vez, en "Para resolver"', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS')
    servidor({ presupuestos: pagina(1), pedidos: pagina(1), compras: { notasPedido: 1, confirmadas: 1 }, hoy: pagina(0, []) })
    mockAncho.mockReturnValue(900)
    pintar()
    await screen.findByLabelText('1 compra por recibir. Confirmadas, sin recepción')

    expect(screen.queryByTestId('inicio-pendientes')).toBeNull()
    expect(screen.getAllByLabelText(/por recibir/)).toHaveLength(1)
  })
})

describe('Inicio: ancho en tablet (P17 A)', () => {
  const columna = () => StyleSheet.flatten(screen.getByTestId('inicio-scroll').props.contentContainerStyle) as ViewStyle

  it('en tablet es una sola columna centrada de FORM_MAX_WIDTH (640), con las ventas de hoy en una columna', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(2, [VENTA_HOY, { ...VENTA_HOY, id: 'v2', codigoPedido: 'A00419' }]) })
    mockAncho.mockReturnValue(1194)
    pintar()
    await screen.findByLabelText(/^Pedido A00418/)

    expect(columna().maxWidth).toBe(FORM_MAX_WIDTH)
    expect(columna().alignSelf).toBe('center')
    expect(StyleSheet.flatten(screen.getByTestId('inicio-recientes').props.style)?.flexDirection).not.toBe('row')
  })

  it('en teléfono no cambia: sin ancho máximo', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    mockAncho.mockReturnValue(390)
    pintar()
    await screen.findByText('Hola, Emanuel')

    expect(columna().maxWidth).toBeUndefined()
  })
})

describe('Inicio: encabezado y "Para resolver" (lámina inicio-general)', () => {
  const { useThemeStore, themeColors } = require('@/libs/theme')
  afterEach(() => useThemeStore.setState({ mode: 'system' }))

  it('el encabezado dice "Hola, <nombre>" con el día debajo, no "Inicio"', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    pintar()
    expect(await screen.findByText('Hola, Emanuel')).toBeTruthy()
    expect(screen.queryByText('Inicio')).toBeNull()
  })

  it('lista solo las filas que el usuario puede ver y que tienen dato, cada una con su destino', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'MOD_STOCK', 'CAP_AUTORIZAR_VENTA')
    servidor({ resumen: { ...RESUMEN, compras: { ...RESUMEN.compras, porRecibir: pendiente(3) } }, hoy: pagina(0, []), dashboard: { salesToday: 1, lowStockAlerts: 18 } })
    pintar()
    const user = userEvent.setup()
    expect(await screen.findByText('Para resolver')).toBeTruthy()
    const lista = screen.getByTestId('para-resolver')
    expect(within(lista).getByLabelText('2 pedidos por autorizar. Bandeja de autorizaciones')).toBeTruthy()
    expect(within(await within(lista).findByLabelText('18 productos bajo el mínimo. Alertas de stock')).getByText('18 productos bajo el mínimo')).toBeTruthy()
    expect(within(lista).getByLabelText('3 compras por recibir. Confirmadas, sin recepción')).toBeTruthy()
    await user.press(within(lista).getByLabelText('18 productos bajo el mínimo. Alertas de stock'))
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/inventario/stock')
    await user.press(within(lista).getByLabelText('2 pedidos por autorizar. Bandeja de autorizaciones'))
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/autorizaciones')
  })

  it('sin permiso de Stock o de Compras, o sin dato, la fila no aparece', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: { ...RESUMEN, compras: null, autorizacionesPendientes: null }, hoy: pagina(0, []), dashboard: { salesToday: 1, lowStockAlerts: 18 } })
    pintar()
    await screen.findByText('Hola, Emanuel')
    expect(screen.queryByLabelText(/Alertas de stock/)).toBeNull()
    expect(screen.queryByLabelText(/por recibir/)).toBeNull()
  })

  it('en teléfono la pantalla no dibuja "Nueva venta": es del botón central de la barra', async () => {
    conPermisos('MOD_VENTAS')
    servidor({ resumen: RESUMEN, hoy: pagina(0, []) })
    pintar()
    await screen.findByText('Hola, Emanuel')
    expect(screen.queryByRole('button', { name: 'Nueva venta' })).toBeNull()
  })

  it('"Para resolver" usa los textos de la galería v2: la cantidad en el título y un punto de color', async () => {
    conPermisos('MOD_VENTAS', 'MOD_COMPRAS', 'MOD_STOCK', 'CAP_AUTORIZAR_VENTA')
    servidor({ resumen: { ...RESUMEN, autorizacionesPendientes: pendiente(1), compras: { ...RESUMEN.compras, porRecibir: pendiente(2) } }, hoy: pagina(0, []), dashboard: { salesToday: 1, lowStockAlerts: 4 } })
    pintar()
    const lista = await screen.findByTestId('para-resolver')
    expect(within(lista).getByText('1 pedido por autorizar')).toBeTruthy()
    expect(within(lista).getByText('Bandeja de autorizaciones')).toBeTruthy()
    expect(await within(lista).findByText('4 productos bajo el mínimo')).toBeTruthy()
    expect(within(lista).getByText('Alertas de stock')).toBeTruthy()
    expect(within(lista).getByText('2 compras por recibir')).toBeTruthy()
    expect(within(lista).getByText('Confirmadas, sin recepción')).toBeTruthy()
    // Sin pastilla con el número suelto: el número va en el título.
    expect(within(lista).queryByText('4')).toBeNull()
  })
})

describe('Inicio: lo guardado se marca una sola vez', () => {
  const sinRespuesta = () => Object.assign(new Error('Aborted'), { name: 'AbortError' })
  const MARCA = /lo último que guardó el teléfono/
  const DEUDAS = { clientesConDeuda: 7, totalDeudaClientes: 640300, totalDeudaVencidaClientes: 2500, proveedoresConDeuda: 2, totalDeudaProveedores: 21150 }
  const TODO = { resumen: RESUMEN, hoy: pagina(3, []), dashboard: { salesToday: 1284500, lowStockAlerts: 4 }, deudas: DEUDAS, otro: [{ id: 'h1' }] }

  /** Inicio con todo cargado; después esas lecturas fallan así y se vuelve a pedir todo. */
  async function cargarYFallar(permisos: string[], fallas: Record<string, unknown>) {
    conPermisos(...permisos)
    servidor(TODO)
    const { qc } = pintar()
    await screen.findByText(ars('640.300,00'))
    if (permisos.includes('MOD_VENTAS')) await screen.findByText(ars('1.284.500,00'))
    expect(screen.queryByText(MARCA)).toBeNull()
    servidor({ ...TODO, ...fallas })
    await act(async () => {
      await qc.refetchQueries()
      await new Promise((r) => setTimeout(r, 50)) // react-query avisa a la pantalla en otra vuelta
    })
  }
  const TODO_FALLA = { resumen: sinRespuesta(), hoy: sinRespuesta(), dashboard: sinRespuesta(), deudas: sinRespuesta(), otro: sinRespuesta() }

  it('sin respuesta, los números siguen a la vista con una sola marca', async () => {
    await cargarYFallar(['MOD_VENTAS', 'MOD_PAGOS', 'MOD_STOCK', 'MOD_VIAJES'], TODO_FALLA)
    expect(screen.getByText(ars('1.284.500,00'))).toBeTruthy()
    expect(screen.getByText(ars('640.300,00'))).toBeTruthy()
    expect(screen.getAllByText(MARCA)).toHaveLength(1)
  })

  it('sin leer Ventas (solo la tarjeta Deudores) también hay una sola marca', async () => {
    await cargarYFallar(['MOD_PAGOS', 'MOD_STOCK'], TODO_FALLA)
    expect(screen.getByText(ars('640.300,00'))).toBeTruthy()
    expect(screen.getAllByText(MARCA)).toHaveLength(1)
  })

  it.each([
    ['las ventas y las alertas de stock', 'dashboard'],
    ['las deudas', 'deudas'],
    ['los pendientes', 'resumen'],
    ['las ventas de hoy', 'hoy'],
    ['las rutas activas', 'otro'],
  ])('alcanza con que no respondan %s', async (_que, clave) => {
    await cargarYFallar(['MOD_VENTAS', 'MOD_PAGOS', 'MOD_STOCK', 'MOD_VIAJES'], { [clave]: sinRespuesta() })
    expect(screen.getAllByText(MARCA)).toHaveLength(1)
  })

  it('lo que el servidor rechaza no es dato guardado: no lleva marca', async () => {
    await cargarYFallar(['MOD_VENTAS', 'MOD_PAGOS'], { dashboard: new ApiError(403, 'No podés ver esto.') })
    expect(screen.queryByText(ars('1.284.500,00'))).toBeNull()
    expect(screen.queryByText(MARCA)).toBeNull()
  })
})

describe('InicioScreen: on a tablet the primary action sits in the top bar', () => {
  it('beside the greeting, keeping the date, and opens a new sale', async () => {
    mockAncho.mockReturnValue(1194)
    useAuthStore.setState({ user: { id: 'u1', username: 'u', nombre: 'Ana', roles: [], permissions: [{ module: 'MOD_VENTAS', canRead: true, canCreate: true }] } } as never)
    servidor({ resumen: RESUMEN })
    pintar()
    const accion = within(screen.getByTestId('topbar-accion')).getByRole('button', { name: 'Nueva venta' })
    expect(screen.getByText(/^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) \d+ de /)).toBeTruthy()
    await userEvent.press(accion)
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/nueva', { dangerouslySingular: true })
  })
})
