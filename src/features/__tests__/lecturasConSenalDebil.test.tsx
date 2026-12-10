/**
 * Señal débil: una lectura que vence a los 15 s deja la consulta en error pero con lo último que trajo. Toda pantalla
 * que lee sigue mostrando ese dato con la marca de cuándo se guardó. Un rechazo del servidor (403, 500) se ve como
 * siempre, y sin nada guardado también. Pantallas reales con react-query real; solo el transporte HTTP es falso.
 */
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import CatalogoScreen from '../../../app/(tabs)/inventario/index'
import StockScreen from '../../../app/(tabs)/inventario/stock'
import CuentasScreen from '../../../app/(tabs)/cuentas/index'
import SociosScreen from '../../../app/(tabs)/socios/index'
import ProveedoresScreen from '../../../app/(tabs)/proveedores/index'
import { ApiError } from '@/core/api/client'
import { DEPOSITO_CENTRAL_ID } from '@/core/constants/depositos'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { BandejaAutorizaciones } from '@/features/autorizaciones/components/BandejaAutorizaciones'
import { CalendarioScreen } from '@/features/calendario/CalendarioScreen'
import { FichaProducto } from '@/features/catalogo/components/FichaProducto'
import { clienteDeLista, pagina } from '@/features/clientes/__testing__/ayuda'
import { FichaCliente } from '@/features/clientes/components/FichaCliente'
import { ListaCompras } from '@/features/compras/components/ListaCompras'
import { estadoDeCuenta, fichaConCuentas, movSocio, paginaDeMovimientosSocio } from '@/features/cuentas/__testing__/servidor'
import { CuentaCorrienteCliente } from '@/features/cuentas/components/CuentaCorrienteCliente'
import { DeudasAProveedores } from '@/features/cuentas/components/DeudasAProveedores'
import { ElegirClienteCobro } from '@/features/cuentas/components/ElegirClienteCobro'
import { ElegirProveedorPago } from '@/features/cuentas/components/ElegirProveedorPago'
import { DeudoresClientes } from '@/features/deudores/components/DeudoresClientes'
import { DeudoresDeInicio } from '@/features/inicio/components/DeudoresDeInicio'
import { InicioDeposito } from '@/features/inicio/components/InicioDeposito'
import { MiDiaScreen } from '@/features/inicio/components/MiDiaScreen'
import { ParaPrepararInicio } from '@/features/inicio/components/ParaPrepararInicio'
import { MovimientosDeStock } from '@/features/inventario/components/MovimientosDeStock'
import { HojasDeRutaScreen } from '@/features/logistica/components/HojasDeRutaScreen'
import { PedidoDetalleModal } from '@/features/logistica/components/PedidoDetalleModal'
import { PreparacionScreen } from '@/features/logistica/picking/PreparacionScreen'
import { PedidoPorPrepararDetalle } from '@/features/logistica/porPreparar/PedidoPorPrepararDetalle'
import { BandejaAvisos } from '@/features/notificaciones/BandejaAvisos'
import { PanelAvisos } from '@/features/notificaciones/PanelAvisos'
import { ListaDePagos } from '@/features/pagos/components/ListaDePagos'
import { FichaProveedor } from '@/features/proveedores/components/FichaProveedor'
import { ReportesScreen } from '@/features/reportes/ReportesScreen'
import { ListaVentasNueva } from '@/features/ventas/components/ListaVentasNueva'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: jest.fn().mockResolvedValue([]) },
}))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({
  DrawerActions: { openDrawer: jest.fn() },
  useNavigation: () => ({ dispatch: jest.fn() }),
  useFocusEffect: jest.fn(),
  useIsFocused: () => true,
}))
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: 390, height: 800, isTablet: false, isTabletLandscape: false, isSmall: false, isMedium: true, isLarge: false, scale: (n: number) => n }),
}))

jest.setTimeout(30_000)
const ESPERA = { timeout: 8000 }
const MARCA = /^Parece que no hay señal\. Mostramos lo último que guardó el teléfono a las \d\d:\d\d\.$/
/** Lo que tira el cliente HTTP cuando el pedido pasa el plazo: un aborto, no un error de red. */
const corte = () => Object.assign(new Error('Aborted'), { name: 'AbortError' })

type Ruta = [fragmento: string, respuesta: unknown]
interface Caso {
  nombre: string
  permisos: string[]
  /** La primera cuyo fragmento esté en la URL. */
  rutas: Ruta[]
  ui: React.ReactElement
  abrir?: () => Promise<void>
  /** Lo que el usuario estaba mirando. */
  dato: string | RegExp
  /** El error de hoy ante un rechazo del servidor. Sin él, hoy el rechazo no dice nada (bandeja con ventas a la vista). */
  error?: string
  /** El del 403, cuando la pantalla lo distingue. */
  error403?: string
  /** Hoy el rechazo deja el dato viejo debajo del aviso rojo: no cambia. */
  elRechazoDejaElDato?: boolean
}

const AHORA = new Date().toISOString()
const DIAS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }
const RESUMEN_VENDEDOR = {
  anio: 2026, mes: 10, periodo: { desde: '2026-10-01', hasta: '2026-10-31' }, vendedorId: 'yo', puedeElegirVendedor: false,
  ventas: { facturado: 3420000, operaciones: 14, ticketPromedio: 1, cobrado: 1, margenBrutoPorcentaje: null },
  comisiones: { devengado: 1, reversiones: 0, neto: 171000, pagado: 0, saldoActual: 1 },
  cobrosPendientes: { total: 640300, clientes: 4, detalle: [] },
}
const CONTEOS = { columnas: [{ clave: 'Confirmada', cantidad: 12 }, { clave: 'EnPreparacion', cantidad: 5 }, { clave: 'Empacada', cantidad: 3 }, { clave: 'NoEntregada', cantidad: 4 }] }
const PRODUCTO = {
  productoId: 'p1', id: 'p1', nombre: 'Saphirus Aerosol', codigoPropio: 'SAP-AER-250', precioVenta: 100, esPadreDeVariantes: false,
  ventaMinimaUnidades: 1, disponible: true, disponibleVentaMinima: true, variantes: [], imageUrl: null,
}
const STOCK_BASE = { depositoId: DEPOSITO_CENTRAL_ID, deposito: 'Central', cantidadTransito: 0, cantidadVirtual: 0, activo: true, puedeVenderse: true, marca: 'Marca', enAlerta: false, stockMinimo: 0 }
const FILA = { ...STOCK_BASE, id: 's1', productoId: 'p-make', producto: 'Make Lavajean', codigoPropio: 'PRO06787', esPadreDeVariantes: false, cantidadActual: 14, cantidadReservada: 6, cantidadDisponible: 8 }
const LINEA = { ...STOCK_BASE, id: 's2', productoId: 'p-linea', producto: 'Aromas 250 ml', codigoPropio: 'PD-0100', esPadreDeVariantes: true, cantidadActual: 226, cantidadReservada: 12, cantidadDisponible: 214 }
const RESUMEN_STOCK = {
  totales: { filas: 2, articulos: 1703, sinStock: 34, enAlerta: 112, conStock: 1557, sinPeso: 5 },
  estados: [], depositos: [{ id: DEPOSITO_CENTRAL_ID, nombre: 'Central', cantidad: 1703 }], lineas: [], marcas: [],
}
const VARIANTES = [{ id: 'v-coco', nombre: 'Coco', codigoPropio: 'PD-0107', stockActual: 108, stockReservado: 12, stockDisponible: 96, precioVenta: 10, activo: true, puedeVenderse: true }]
const MOVIMIENTOS = [{ id: 'm1', fecha: '2026-11-11T13:42:00Z', tipoMovimiento: 2, tipoLabel: 'Venta', cantidad: -6, direccion: 'Salida', usuarioNombre: 'Vendedor Ejemplo' }]
const AVISO = {
  id: 'n1', tipo: 'VentaAutorizada', severidad: 'Info', presentacion: 'Toast', leida: false, fechaCreacion: '2026-10-16T12:05:00Z',
  titulo: 'Venta A00421 autorizada', mensaje: 'Ya podés prepararla.', accion: { destino: 'Venta', entidadId: 'v-9', etiqueta: 'Ver venta' },
}
const HOJA = { id: 'h1', codigo: 'HR-0142', choferNombre: 'Juan Pérez', vehiculoPatente: 'AB123CD', estado: 2, fechaSalida: AHORA, cantidadParadas: 4, distanciaTotalMetros: 0, rutaCalculada: false }
const VENTA = { venta: { id: 'v1', observaciones: null, totalAmount: 1000 }, detalles: [{ id: 'd1', productoNombre: 'Lavandina Ayudín 2 L', cantidad: 60 }], bultos: [] }
const PEDIDO = {
  id: 'v1', codigoPedido: 'A00417', clienteNombre: 'Autoservicio Carlos', vendedorNombre: 'Ana', direccion: 'Juan B. Justo 6376',
  estado: 2, metodoEntrega: 1, metodoEntregaNombre: 'LogisticaPropia', fechaEntrega: '2026-10-05T13:00:00Z', itemsCount: 1, unidadesCount: 48, piezasCount: 0, version: 1,
}
const COMPRA = { id: 'k1', numero: 1783, proveedorId: 'p1', razonSocialProveedor: 'Molinos SA', fecha: AHORA, estado: 'Pendiente', totalAmount: 1117500, itemsCount: 3, eliminada: false }
const PROVEEDOR = { ...clienteDeLista(), id: 'p1', tipo: 'Proveedor', razonSocial: 'Molinos SA', nombreFantasia: '', displayName: 'Molinos SA' }
const VENTA_DE_LISTA = {
  id: 'v7', codigoPedido: 'A00777', vendedorNombre: 'Emanuel Parraquini', direccionCliente: 'Juan B. Justo 6376', nombreFantasiaCliente: 'Carlos',
  razonSocialCliente: 'Carlos SRL', fecha: AHORA, estado: 'Confirmada', totalAmount: 93000, tipoOperacion: 2,
}
const PENDIENTE = {
  id: 'a', clienteId: 'c-a', clienteDisplayName: 'Dirección a - Cliente a', vendedorId: 'v1', vendedorNombre: 'Emanuel Parraquini',
  totalAmount: 1000, totalCurrency: 'ARS', fechaPendiente: '2026-10-11T10:00:00Z', motivoPendienteAutorizacion: 4,
}
const DEUDOR = { socioId: 'c1', razonSocial: 'Graciela Ruiz', cuit: '27243891563', saldoDeuda: 186420, saldoTst: 132020, saldoNormal: 54400, moneda: 'ARS', puedeVerCuentaCorriente: true, diasDeudaMasVieja: 40 }
const PAGO = { id: 'g1', fecha: AHORA, monto: 25000, moneda: 'ARS', tipoNombre: 'Pago a proveedor', cuentaOrigenNombre: 'Caja', socioRazonSocial: 'Molinos SA', factor: -1, esAnulacion: false, estaAnulado: false, fuente: 'pago' }

const STOCK = ['MOD_STOCK', 'MOD_CATALOGO', 'CAP_VER_CANTIDADES_STOCK']
const CUENTAS = ['MOD_PAGOS', 'MOD_CC', 'MOD_CLIENTES', 'MOD_VENTAS']
const COMPRAS = ['MOD_PAGOS', 'MOD_CC', 'MOD_COMPRAS', 'MOD_PROVEEDORES', 'CAP_VER_TESORERIA']
const RUTAS_STOCK: Ruta[] = [
  ['/Stocks/resumen', RESUMEN_STOCK], ['/Stocks/movimientos', pagina(MOVIMIENTOS, 1)], ['/Stocks?', pagina([FILA, LINEA], 2)], ['/p-linea/variantes', VARIANTES],
]
const RUTAS_CLIENTE: Ruta[] = [
  ['/estado-cuenta', estadoDeCuenta()], ['/movimientos', paginaDeMovimientosSocio([movSocio('m1', AHORA, { debe: 186420, referencia: 'Venta A00417' })])],
  ['/Ventas?', pagina([VENTA_DE_LISTA], 1)], ['/socios-comerciales/c1', fichaConCuentas()], ['/socios-comerciales?', pagina([clienteDeLista()], 1)],
]
const RUTAS_PROVEEDOR: Ruta[] = [
  ['/socios-comerciales/p1', { ...PROVEEDOR, condicionesDeCompraFaltantes: [] }], ['/socios-comerciales?', pagina([PROVEEDOR], 1)], ['/Compras?', pagina([COMPRA], 1)],
]
const tocar = (name: string | RegExp, role: 'button' | 'tab' = 'button') => async () => {
  await userEvent.press(await screen.findByRole(role, { name }, ESPERA))
}

const CASOS: Caso[] = [
  {
    nombre: 'Inicio: deudores', permisos: ['MOD_PAGOS'], ui: <DeudoresDeInicio />, dato: /640\.300/, error: 'No se pudieron cargar los deudores.',
    rutas: [['/deudas/resumen', { clientesConDeuda: 4, totalDeudaClientes: 640300, totalDeudaVencidaClientes: 0 }]],
  },
  {
    nombre: 'Inicio del vendedor: ventas de hoy', permisos: ['MOD_VENTAS'], ui: <MiDiaScreen />, dato: /1\.284\.500/, error: 'No se pudieron cargar las ventas de hoy.',
    rutas: [['/Dashboard/summary', { salesToday: 1284500 }], ['/resumen-vendedor', RESUMEN_VENDEDOR], ['/Ventas?', pagina([], 3)]],
  },
  {
    nombre: 'Inicio del vendedor: números del mes', permisos: ['MOD_VENTAS'], ui: <MiDiaScreen />, dato: /3\.420\.000/, error: 'No se pudieron cargar tus números del mes.',
    rutas: [['/Dashboard/summary', { salesToday: 1284500 }], ['/resumen-vendedor', RESUMEN_VENDEDOR], ['/Ventas?', pagina([], 3)]],
  },
  {
    nombre: 'Inicio del vendedor: sus cobros pendientes', permisos: ['MOD_VENTAS'], ui: <MiDiaScreen />, dato: /640\.300/, error: 'No se pudieron cargar los deudores.',
    rutas: [['/Dashboard/summary', { salesToday: 1284500 }], ['/resumen-vendedor', RESUMEN_VENDEDOR], ['/Ventas?', pagina([], 3)]],
  },
  {
    nombre: 'Inicio del depósito: alertas de stock', permisos: ['MOD_STOCK', 'CAP_OPERAR_DEPOSITO'], ui: <InicioDeposito />, dato: '47 productos', error: 'No se pudo cargar el stock.',
    rutas: [['/Dashboard/summary', { lowStockAlerts: 47 }], ['/preparacion/conteos', CONTEOS]],
  },
  {
    nombre: 'Inicio: para preparar', permisos: ['MOD_STOCK', 'MOD_VIAJES', 'CAP_OPERAR_DEPOSITO'], ui: <ParaPrepararInicio hoy="2026-10-09" />, dato: '12 pedidos para preparar hoy', error: 'No se pudo cargar lo que hay para preparar.',
    rutas: [['/preparacion/conteos', CONTEOS]],
  },
  {
    nombre: 'Ficha del producto', permisos: STOCK, ui: <FichaProducto productoId="p1" />, dato: 'Saphirus Aerosol', error: 'No se pudo cargar el producto.',
    rutas: [['/catalogo/p1', PRODUCTO]],
  },
  {
    nombre: 'Catálogo', permisos: STOCK, ui: <CatalogoScreen />, dato: 'Saphirus Aerosol', error: 'No pudimos cargar el catálogo',
    rutas: [['/catalogo?', pagina([PRODUCTO], 1)]],
  },
  { nombre: 'Stock', permisos: STOCK, ui: <StockScreen />, dato: 'Make Lavajean', error: 'No pudimos cargar el stock', rutas: RUTAS_STOCK },
  { nombre: 'Stock: totales', permisos: STOCK, ui: <StockScreen />, dato: '1703', error: 'No se pudieron cargar los totales del inventario.', rutas: RUTAS_STOCK },
  {
    nombre: 'Stock: fragancias de una línea', permisos: STOCK, ui: <StockScreen />, abrir: tocar('Ver fragancias'), dato: '96 disponibles · 12 reservadas', error: 'No pudimos cargar el stock', rutas: RUTAS_STOCK,
  },
  {
    nombre: 'Stock: movimientos', permisos: STOCK, ui: <MovimientosDeStock visible onCerrar={() => {}} productoId="p-make" producto="Make Lavajean" />, dato: 'Vendedor Ejemplo', error: 'No pudimos cargar el historial', rutas: RUTAS_STOCK,
  },
  {
    nombre: 'Cuenta corriente del cliente', permisos: CUENTAS, ui: <CuentaCorrienteCliente socioId="c1" />, dato: /Venta A00417/, error: 'ApiError rechazo', rutas: RUTAS_CLIENTE,
  },
  { nombre: 'Ficha del cliente', permisos: CUENTAS, ui: <FichaCliente id="c1" />, dato: 'Av. del Valle 89', error: 'ApiError rechazo', rutas: RUTAS_CLIENTE },
  { nombre: 'Ficha del proveedor', permisos: COMPRAS, ui: <FichaProveedor id="p1" />, dato: 'Molinos SA', error: 'ApiError rechazo', rutas: RUTAS_PROVEEDOR },
  {
    nombre: 'Calendario', permisos: ['MOD_VENTAS', 'MOD_CALENDARIO'], ui: <CalendarioScreen />, dato: 'Llamar al contador', error: 'No se pudo cargar el calendario.',
    rutas: [['dias-entrega', DIAS], ['feriados', []], ['/Calendario?', [{ origenId: 'o', origen: 'Manual', tipo: 'Manual', estado: 'Pendiente', esFinanciero: false, fecha: AHORA.slice(0, 10), titulo: 'Llamar al contador' }]]],
  },
  { nombre: 'Reportes', permisos: ['MOD_VENTAS'], ui: <ReportesScreen />, dato: /3\.420\.000/, error: 'No pudimos cargar los reportes', rutas: [['/resumen-vendedor', RESUMEN_VENDEDOR]] },
  { nombre: 'Avisos', permisos: [], ui: <BandejaAvisos />, dato: AVISO.titulo, error: 'ApiError rechazo', rutas: [['otificaciones', { items: [AVISO], noLeidas: 1, hayMas: false }]] },
  { nombre: 'Panel de avisos', permisos: [], ui: <PanelAvisos />, dato: AVISO.titulo, error: 'No se pudieron cargar los avisos.', rutas: [['otificaciones', { items: [AVISO], noLeidas: 1, hayMas: false }]] },
  { nombre: 'Hojas de ruta', permisos: ['MOD_VIAJES'], ui: <HojasDeRutaScreen />, dato: /HR-0142/, error: 'No se pudieron cargar las hojas de ruta.', rutas: [['/hojas-ruta', [HOJA]]] },
  { nombre: 'Pedido por preparar', permisos: ['MOD_VENTAS'], ui: <PedidoPorPrepararDetalle pedido={PEDIDO as never} />, dato: /Lavandina Ayudín 2 L/, error: 'No pudimos cargar las líneas del pedido', error403: 'No tenés acceso a las líneas de este pedido', rutas: [['/Ventas/v1', VENTA]] },
  {
    nombre: 'Contenido del pedido', permisos: ['MOD_VENTAS'], ui: <PedidoDetalleModal ventaId="v1" clienteNombre="Carlos" isVisible onClose={() => {}} />, dato: /Lavandina Ayudín 2 L/, error: 'No se pudo cargar el pedido', rutas: [['/Ventas/v1', VENTA]],
  },
  {
    nombre: 'Tablero de preparación', permisos: ['MOD_VIAJES', 'CAP_OPERAR_DEPOSITO', 'MOD_VENTAS'], ui: <PreparacionScreen />, dato: /Juan B\. Justo 6376/, elRechazoDejaElDato: true,
    rutas: [['/preparacion/conteos', CONTEOS], ['estado=2&', pagina([PEDIDO], 1)], ['ventas-para-preparacion', pagina([], 0)], ['dias-entrega', DIAS], ['feriados', []], ['/Depositos', []], ['/vendedores', []], ['/Ventas/v1', VENTA]],
  },
  // De acá para abajo la lista ya quedaba a la vista, pero un pedido vencido decía "falló" en rojo en vez de "es lo guardado".
  { nombre: 'Ventas', permisos: ['MOD_VENTAS'], ui: <ListaVentasNueva detalle={() => <></>} />, dato: /93\.000/, error: 'No se pudieron cargar las ventas.', elRechazoDejaElDato: true, rutas: [['borradores/mios', []], ['/Ventas?', pagina([VENTA_DE_LISTA], 1)]] },
  { nombre: 'Compras', permisos: COMPRAS, ui: <ListaCompras detalle={() => <></>} />, dato: /1\.117\.500/, error: 'No se pudieron cargar las compras.', elRechazoDejaElDato: true, rutas: RUTAS_PROVEEDOR },
  { nombre: 'Pagos', permisos: COMPRAS, ui: <ListaDePagos onVolver={() => {}} />, dato: 'Molinos SA', error: 'ApiError rechazo', elRechazoDejaElDato: true, rutas: [['/Tesoreria', pagina([PAGO], 1)]] },
  { nombre: 'Deudores', permisos: CUENTAS, ui: <DeudoresClientes onAbrir={() => {}} />, dato: /Graciela Ruiz/, error: 'ApiError rechazo', elRechazoDejaElDato: true, rutas: [['/deudas/clientes', { pagina: pagina([DEUDOR], 1), deudaTotal: 186420 }]] },
  { nombre: 'Deudas con proveedores', permisos: COMPRAS, ui: <DeudasAProveedores />, dato: /Molinos SA/, error: 'ApiError rechazo', elRechazoDejaElDato: true, rutas: [['/deudas/proveedores', { pagina: pagina([{ ...DEUDOR, socioId: 'p1', razonSocial: 'Molinos SA' }], 1), deudaTotal: 186420 }]] },
  { nombre: 'Autorizaciones', permisos: ['MOD_VENTAS', 'CAP_AUTORIZAR_VENTA'], ui: <BandejaAutorizaciones rutaDetalle={(id) => `/detalle/${id}`} detalle={() => <></>} />, dato: /Dirección a/, elRechazoDejaElDato: true, rutas: [['endientes', [PENDIENTE]]] },
  { nombre: 'Cuentas corrientes', permisos: CUENTAS, ui: <CuentasScreen />, dato: /Av\. del Valle 89/, error: 'ApiError rechazo', elRechazoDejaElDato: true, rutas: RUTAS_CLIENTE },
  { nombre: 'Clientes', permisos: CUENTAS, ui: <SociosScreen />, dato: /Av\. del Valle 89/, error: 'ApiError rechazo', elRechazoDejaElDato: true, rutas: RUTAS_CLIENTE },
  { nombre: 'Proveedores', permisos: COMPRAS, ui: <ProveedoresScreen />, dato: 'Molinos SA', error: 'ApiError rechazo', elRechazoDejaElDato: true, rutas: RUTAS_PROVEEDOR },
  { nombre: 'Cobrar: elegir cliente', permisos: CUENTAS, ui: <ElegirClienteCobro seleccionadoId={null} onElegir={() => {}} onContinuar={() => {}} puedeCobrar />, dato: /Av\. del Valle 89/, error: 'ApiError rechazo', elRechazoDejaElDato: true, rutas: RUTAS_CLIENTE },
  { nombre: 'Pagar: elegir proveedor', permisos: COMPRAS, ui: <ElegirProveedorPago seleccionadoId={null} onElegir={() => {}} onContinuar={() => {}} puedePagar />, dato: 'Molinos SA', error: 'ApiError rechazo', elRechazoDejaElDato: true, rutas: RUTAS_PROVEEDOR },
]

function servir(rutas: Ruta[]) {
  mockGet.mockImplementation((url: string) => {
    const ruta = rutas.find(([fragmento]) => url.includes(fragmento))
    return ruta ? Promise.resolve(ruta[1]) : Promise.reject(new ApiError(404, `sin respuesta: ${url}`))
  })
}
function pintar(caso: Caso) {
  useAuthStore.setState({
    user: { id: 'u1', username: 'u', roles: [], permissions: caso.permisos.map((module) => ({ module, canRead: true, canCreate: true, canUpdate: true })) },
  } as never)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 1, gcTime: Infinity } } })
  render(<QueryClientProvider client={qc}>{caso.ui}</QueryClientProvider>)
  return qc
}
/** Carga con señal, y después toda lectura falla con `error`. */
async function cargarYFallar(caso: Caso, error: () => Error) {
  servir(caso.rutas)
  const qc = pintar(caso)
  await caso.abrir?.()
  expect((await screen.findAllByText(caso.dato, {}, ESPERA)).length).toBeGreaterThan(0)
  expect(screen.queryByText(MARCA)).toBeNull()
  mockGet.mockImplementation(() => Promise.reject(error()))
  await act(async () => { await qc.refetchQueries() })
}

describe.each(CASOS)('$nombre', (caso) => {
  it('si el pedido vence, sigue a la vista lo último con la hora en que se guardó', async () => {
    await cargarYFallar(caso, corte)
    expect((await screen.findAllByText(MARCA, {}, ESPERA)).length).toBeGreaterThan(0)
    expect(screen.queryAllByText(caso.dato).length).toBeGreaterThan(0)
    if (caso.error) expect(screen.queryByText(caso.error)).toBeNull()
  })

  it.each([403, 500])('si el servidor rechaza (%i), se ve el error de siempre', async (status) => {
    await cargarYFallar(caso, () => new ApiError(status, 'ApiError rechazo'))
    const error = (status === 403 && caso.error403) || caso.error
    if (error) expect((await screen.findAllByText(error, {}, ESPERA)).length).toBeGreaterThan(0)
    expect(screen.queryByText(MARCA)).toBeNull()
    if (!caso.elRechazoDejaElDato) expect(screen.queryByText(caso.dato)).toBeNull()
  })

  it('si el pedido vence sin nada guardado, no inventa un dato ni la marca', async () => {
    mockGet.mockImplementation(() => Promise.reject(corte()))
    pintar(caso)
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    expect(screen.queryByText(MARCA)).toBeNull()
    expect(screen.queryByText(caso.dato)).toBeNull()
  })
})

const caso = (nombre: string) => CASOS.find((c) => c.nombre === nombre)!

it('lo vendido que se guardó ayer no se muestra como "Ventas de hoy"', async () => {
  const inicio = caso('Inicio del vendedor: ventas de hoy')
  servir(inicio.rutas)
  const qc = pintar(inicio)
  await screen.findByText(inicio.dato, {}, ESPERA)
  const tablero = qc.getQueryCache().getAll().find((q) => q.queryKey.includes('dashboard'))!
  act(() => { qc.setQueryData(tablero.queryKey, tablero.state.data, { updatedAt: Date.now() - 24 * 60 * 60_000 }) })
  mockGet.mockImplementation(() => Promise.reject(corte()))
  await act(async () => { await qc.refetchQueries({ queryKey: tablero.queryKey }) })
  expect(await screen.findByText('No se pudieron cargar las ventas de hoy.', {}, ESPERA)).toBeOnTheScreen()
  expect(screen.queryByText(inicio.dato)).toBeNull()
  expect(screen.queryByText(MARCA)).toBeNull()
})

describe('Cuenta corriente con un servidor sin el endpoint de movimientos del socio', () => {
  const cuenta: Caso = {
    ...caso('Cuenta corriente del cliente'),
    rutas: [['/socios/c1/movimientos', null], ['/movimientos', { movimientos: pagina([{ id: 'v1', fecha: AHORA, concepto: 'Venta', referencia: 'Venta A00417', debe: 100, haber: 0, saldo: 100 }], 1) }], ...RUTAS_CLIENTE],
  }

  it('si las dos cuentas no contestan, quedan sus movimientos con la marca', async () => {
    await cargarYFallar(cuenta, corte)
    expect(await screen.findByText(MARCA, {}, ESPERA)).toBeOnTheScreen()
    expect(screen.getAllByText(cuenta.dato).length).toBeGreaterThan(0)
    expect(screen.queryByText('No se pudieron cargar los movimientos.')).toBeNull()
  })

  it('si una cuenta es rechazada y la otra no contesta, se ve el rechazo', async () => {
    servir(cuenta.rutas)
    const qc = pintar(cuenta)
    await screen.findAllByText(cuenta.dato, {}, ESPERA)
    let pedidos = 0
    mockGet.mockImplementation(() => Promise.reject(pedidos++ === 0 ? new ApiError(403, 'ApiError rechazo') : corte()))
    await act(async () => { await qc.refetchQueries({ predicate: (q) => JSON.stringify(q.state.data ?? '').includes('A00417') }) })
    expect(pedidos).toBe(2)
    expect(await screen.findByText('ApiError rechazo', {}, ESPERA)).toBeOnTheScreen()
    expect(screen.queryByText(MARCA)).toBeNull()
  })
})
