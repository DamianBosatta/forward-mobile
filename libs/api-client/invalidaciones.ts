import type { Query, QueryClient, QueryKey } from '@tanstack/react-query'
import { esSinRespuesta } from '@/core/api/errores'
import { inicioKeys } from '@/core/query/inicioKeys'
import { cuentasKeys } from '@/features/cuentas/api/queries'
import { gastosKeys } from '@/features/gastos/api/gastos'
import { pagosKeys } from '@/features/pagos/api/pagos'
import { adminKeys } from './admin'
import { calendarioKeys } from './calendario'
import { catalogoKeys } from './catalogo'
import { comprasKeys } from './compras'
import { depositosKeys } from './depositos'
import { direccionesEntregaKeys } from './direcciones-entrega'
import { finanzasKeys } from './finanzas'
import { logisticaKeys, pickingKeys } from './logistica'
import { notificacionesKeys } from './notificaciones'
import { productosKeys } from './productos'
import { reportesKeys } from './reportes'
import { sociosKeys } from './socios'
import { stockConsultaKeys, stockKeys } from './stock'
import { tesoreriaKeys } from './tesoreria'
import { comisionesKeys, ventasKeys } from './ventas'

/**
 * LA regla de qué se refresca cuando cambia algo (datos-al-dia, S3). Una función por cambio de
 * dominio, nombrada por lo que cambió: cada mutación llama a la que le toca en vez de acordarse a
 * mano de cada pantalla que muestra ese dato. Si una pantalla nueva muestra algo, su clave tiene que
 * colgar de una raíz que se invalida acá; si cambia algo que ya existe, el efecto cruzado se agrega
 * acá y lo heredan todas las mutaciones.
 *
 * Es el único archivo fuera de los tests que puede llamar a `invalidateQueries`, `refetchQueries` o
 * `resetQueries` (lo vigila `libs/api-client/__tests__/invalidaciones.guarda.test.ts`).
 *
 * Todas devuelven la promesa para que el `onSuccess` la retorne: la mutación termina cuando las
 * pantallas abiertas ya tienen el dato fresco. `invalidarPorEntidad` es la puerta de entrada del
 * aviso en vivo del backend (`{ tipo, id }`).
 */

type Qc = QueryClient

/** Invalida cada clave y espera a que se refresquen las consultas activas. */
async function refrescar(queryClient: Qc, ...claves: readonly QueryKey[]): Promise<void> {
  await Promise.all(claves.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
}

/** Junta varios efectos en una sola promesa. */
async function juntar(...efectos: Promise<void>[]): Promise<void> {
  await Promise.all(efectos)
}

// ── Inicio, todo y lo que se ve al volver ────────────────────────────────────

/** El resumen de Inicio (Ventas y Compras): lo mueve cualquier mutación. */
export function invalidarInicio(queryClient: Qc): Promise<void> {
  // Sin cancelar un pedido en vuelo: la regla de la propia mutación ya pudo haber pedido el resumen y se comparte ese pedido.
  return queryClient.invalidateQueries({ queryKey: inicioKeys.all }, { cancelRefetch: false })
}

/**
 * Todo lo que está en caché queda vieja y las consultas activas se vuelven a pedir. Para cuando no
 * se sabe qué cambió: otro usuario o depósito en el teléfono, o el aviso en vivo que volvió a
 * conectar (pudo perderse algún aviso).
 */
export async function invalidarTodo(queryClient: Qc): Promise<void> {
  await queryClient.invalidateQueries()
}

/**
 * Al volver a una pantalla ya montada: vuelve a pedir lo activo que ya venció (`staleTime`), no lo que
 * está fresco. Sin `claves` son todas las consultas activas; con `claves`, solo las de esas raíces.
 */
export async function refrescarVencidas(queryClient: Qc, claves?: readonly QueryKey[]): Promise<void> {
  const raices = claves && claves.length > 0 ? claves : [undefined]
  await Promise.all(
    raices.map((queryKey) => queryClient.refetchQueries({ queryKey, type: 'active', stale: true })),
  )
}

/**
 * El aviso en vivo volvió a conectar y pudo perderse algún aviso (MP-03). Antes se invalidaba toda la caché y se
 * volvía a pedir todo lo montado, aunque estuviera fresco (20 páginas de catálogo incluidas). Ahora: lo montado se
 * pide de nuevo solo si ya venció (`staleTime`), y lo que no tiene pantalla se marca vieja sin pedirlo, así se baja
 * recién al volver a abrirlo.
 */
export async function refrescarAlReconectar(queryClient: Qc): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ type: 'inactive', refetchType: 'none' }),
    refrescarVencidas(queryClient),
  ])
}

/** Vuelve a pedir una consulta exacta aunque su pantalla esté desactivada pero montada (revalidar el stock antes de confirmar). */
export function refrescarExacta(queryClient: Qc, queryKey: QueryKey): Promise<void> {
  return queryClient.refetchQueries({ queryKey, exact: true })
}

/** Marca vieja una consulta sin volver a pedirla (el borrador que se está editando acá). */
export function marcarVieja(queryClient: Qc, queryKey: QueryKey): Promise<void> {
  return queryClient.invalidateQueries({ queryKey, refetchType: 'none' })
}

/**
 * Vuelve a pedir, una vez, lo montado que quedó marcado viejo sin pedirse (ver `marcarPorCambioDeVenta`). Comparte el
 * pedido que ya esté en vuelo (el de `useRefrescarAlEnfocar`). El catálogo completo de la venta no entra: no se baja entero.
 */
export function refrescarMarcadas(queryClient: Qc): Promise<void> {
  return queryClient.refetchQueries(
    { type: 'active', predicate: (q) => q.state.isInvalidated && !esCatalogoDeVenta(q.queryKey) },
    { cancelRefetch: false },
  )
}

/** Lo que está en pantalla y no tuvo respuesta: sigue colgado, o se cortó. Lo que el servidor rechazó no entra. */
const sinRespuesta = (q: Query) => q.state.fetchStatus === 'fetching' || esSinRespuesta(q.state.error)

/**
 * Vuelve a pedir, ya, las lecturas de la pantalla que no tuvieron respuesta. Solo esas: pedir todo de nuevo gastaría el
 * cupo por minuto del usuario. Lo colgado se corta primero (React Query, si no, se sube al pedido viejo), en silencio y
 * sin volver atrás para que la pantalla no pase por "ni carga ni datos". Las escrituras no son consultas: no las toca.
 */
export function reintentarLecturas(queryClient: Qc): void {
  const claves = new Set(queryClient.getQueryCache().findAll({ type: 'active', predicate: sinRespuesta }).map((q) => q.queryHash))
  const filtro = { type: 'active' as const, predicate: (q: Query) => claves.has(q.queryHash) }
  void queryClient.cancelQueries(filtro, { silent: true, revert: false })
  void queryClient.refetchQueries(filtro)
}

// ── Stock y productos ────────────────────────────────────────────────────────

/**
 * El catálogo completo de la venta (propio y de un depósito ajeno): cuelga de `productosKeys.all` y son hasta 20
 * páginas de 1000. Debe coincidir con `CLAVE_CATALOGO` (features/venta-nueva/hooks/useCatalogoVenta.ts); lo cuida una prueba.
 */
const CATALOGO_DE_VENTA = [...productosKeys.all, 'catalogoVenta', 'completo'] as const

const esCatalogoDeVenta = (queryKey: QueryKey): boolean =>
  CATALOGO_DE_VENTA.every((parte, i) => queryKey[i] === parte)

/**
 * Vuelve a pedir el catálogo completo de la venta. Solo para cambios de producto o precio y para la reconexión del
 * aviso en vivo: un aviso de stock ya parchea la fila en sitio y no baja el catálogo entero (MP-01).
 */
export function invalidarCatalogoDeVenta(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, CATALOGO_DE_VENTA)
}

/**
 * Después de MI venta o compra: el catálogo completo queda vieja (el stock cambió) pero no se vuelve a bajar ahora;
 * la próxima pantalla que lo monta lo pide (MR-R9-01). El aviso en vivo no pasa por acá: parchea la fila en sitio (MP-01).
 */
function marcarViejoElCatalogoDeVenta(queryClient: Qc): Promise<void> {
  return marcarVieja(queryClient, CATALOGO_DE_VENTA)
}

/**
 * Stock físico y virtual: listados de stock, consultas de inventario, catálogo de consulta y reportes. El catálogo
 * completo de la venta no entra: el aviso en vivo parchea su stock en sitio (`invalidarCatalogoDeVenta` lo refresca).
 */
export function invalidarStock(queryClient: Qc): Promise<void> {
  return invalidarSalvoCatalogoDeVenta(queryClient, raicesDeStock())
}

// Función y no constante: este archivo y los de las claves se importan entre sí.
const raicesDeStock = (): QueryKey[] => [stockKeys.all, stockConsultaKeys.all, catalogoKeys.all, reportesKeys.all, productosKeys.all]

/** Invalida cada raíz salvo el catálogo completo de la venta. Con `refetchType: 'none'` solo las marca viejas. */
async function invalidarSalvoCatalogoDeVenta(queryClient: Qc, raices: readonly QueryKey[], refetchType?: 'none'): Promise<void> {
  await Promise.all(raices.map((queryKey) =>
    queryClient.invalidateQueries({ queryKey, refetchType, predicate: (q) => !esCatalogoDeVenta(q.queryKey) }),
  ))
}

/** Precio, costo, estado o variantes de un producto: ficha, listados, stock y catálogo. */
export function invalidarProductosYCatalogo(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, productosKeys.all, catalogoKeys.all, stockKeys.all, stockConsultaKeys.all)
}

/** Depósitos (alta, edición, baja). */
export function invalidarDepositos(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, depositosKeys.all)
}

/** Un depósito cambió y con él lo que mostraba el stock. */
export function invalidarDepositosYStock(queryClient: Qc): Promise<void> {
  return juntar(invalidarDepositos(queryClient), invalidarStock(queryClient))
}

// ── Cuentas, caja y tesorería ────────────────────────────────────────────────

/** Cuentas corrientes, sus deudas y los socios (saldo y deuda de cada uno). */
function invalidarCuentasYDeudas(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, ...raicesDeCuentasYDeudas())
}

const raicesDeCuentasYDeudas = (): QueryKey[] => [cuentasKeys.all, sociosKeys.all]

/** La caja del depósito: cajas activas y movimientos. */
export function invalidarCaja(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, finanzasKeys.caja, finanzasKeys.cajas)
}

/** La plata cambió de caja (o volvió): cajas y la lista de transferencias de efectivo, también tras un 409. */
export function invalidarPorTransferenciaDeEfectivo(queryClient: Qc): Promise<void> {
  return juntar(invalidarCaja(queryClient), refrescar(queryClient, ['caja', 'transferencias']))
}

/** Tesorería y la lista de pagos y cobros (sale de la misma fuente). */
function invalidarTesoreria(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, tesoreriaKeys.all, pagosKeys.all)
}

/** Se movió dinero (cobro, pago, devolución): cuentas, deudas, caja, tesorería, ventas y compras. */
export function invalidarPorMovimientoDeDinero(queryClient: Qc): Promise<void> {
  return juntar(
    invalidarCuentasYDeudas(queryClient),
    invalidarCaja(queryClient),
    invalidarTesoreria(queryClient),
    refrescar(queryClient, ventasKeys.all, comprasKeys.all, comisionesKeys.simulacion, reportesKeys.all),
  )
}

/** Un gasto: gastos, cuentas, tesorería y caja. */
export function invalidarPorCambioDeGasto(queryClient: Qc): Promise<void> {
  return juntar(
    refrescar(queryClient, gastosKeys.all),
    invalidarCuentasYDeudas(queryClient),
    invalidarTesoreria(queryClient),
    invalidarCaja(queryClient),
  )
}

/** Un movimiento interno entre cuentas: cuentas y tesorería. */
export function invalidarPorMovimientoInterno(queryClient: Qc): Promise<void> {
  return juntar(invalidarCuentasYDeudas(queryClient), invalidarTesoreria(queryClient))
}

// ── Ventas y logística ───────────────────────────────────────────────────────

/**
 * Cambió una venta (alta, edición, confirmación, autorización, cancelación, preparación, empaque,
 * entrega, o la cola sin señal que se acaba de enviar): ventas, preparación, logística, cuentas,
 * stock, comisiones, avisos e Inicio.
 */
export function invalidarPorCambioDeVenta(queryClient: Qc): Promise<void> {
  return juntar(efectosDeCambioDeVenta(queryClient), marcarViejoElCatalogoDeVenta(queryClient))
}

/** Lo que mueve una venta, sin tocar el catálogo completo: es la regla del aviso en vivo, que parchea su stock en sitio. */
function efectosDeCambioDeVenta(queryClient: Qc): Promise<void> {
  return invalidarSalvoCatalogoDeVenta(queryClient, raicesDeVenta())
}

/**
 * El aviso de la venta que se está editando acá: es el eco del propio autoguardado (uno por cada cambio). Alcanza a lo
 * mismo que `efectosDeCambioDeVenta`, pero solo lo marca viejo: pedirlo en cada autoguardado pasaba el límite de 200
 * pedidos por minuto y congelaba la app. Se pide al salir de la venta (`refrescarMarcadas`) o al montar otra pantalla.
 */
function marcarPorCambioDeVenta(queryClient: Qc): Promise<void> {
  return invalidarSalvoCatalogoDeVenta(queryClient, raicesDeVenta(), 'none')
}

const raicesDeVenta = (): QueryKey[] => [
  ventasKeys.all,
  pickingKeys.all,
  logisticaKeys.all,
  comisionesKeys.simulacion,
  notificacionesKeys.all,
  inicioKeys.all,
  ...raicesDeStock(),
  ...raicesDeCuentasYDeudas(),
]

/** Borradores automáticos de la venta del usuario. */
export function invalidarBorradoresDeVenta(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, ventasKeys.borradoresMios())
}

/**
 * Una hoja de ruta cambió (armar, iniciar, reportar parada, entregar, cancelar). Con `hojaId` se
 * refrescan esa hoja y el listado; sin él, toda la logística. En los dos casos también ventas,
 * preparación, cuentas e Inicio: una entrega cambia el estado de las ventas y lo que se debe.
 */
export function invalidarPorCambioDeHojaDeRuta(queryClient: Qc, hojaId?: string | null): Promise<void> {
  return juntar(
    refrescar(
      queryClient,
      ...(hojaId
        ? [logisticaKeys.hojaRuta(hojaId), logisticaKeys.hojasRuta(), logisticaKeys.ventasEmpacadas()]
        : [logisticaKeys.all]),
      pickingKeys.all,
      ventasKeys.all,
      inicioKeys.all,
    ),
    invalidarCuentasYDeudas(queryClient),
  )
}

/** El chofer cobró (o no) una parada de cobro: la hoja de ruta y el dinero que entró. */
export function invalidarPorCobroDeParada(queryClient: Qc, hojaId: string): Promise<void> {
  return juntar(invalidarPorCambioDeHojaDeRuta(queryClient, hojaId), invalidarPorMovimientoDeDinero(queryClient))
}

/** Flota, choferes y demás datos de logística que no tocan ventas. */
export function invalidarLogistica(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, logisticaKeys.all)
}

/**
 * Una rendición del chofer (se rinde en la web): el viaje pasa a Rendida y el dinero entra a tesorería y a las
 * cuentas. Como la regla `rendicion` de la web (`invalidarPorRendicion`), con lo que mobile muestra.
 */
function invalidarPorRendicion(queryClient: Qc): Promise<void> {
  return juntar(invalidarLogistica(queryClient), invalidarTesoreria(queryClient), invalidarCuentasYDeudas(queryClient))
}

// ── Compras ──────────────────────────────────────────────────────────────────

/** Cambió una compra (alta, edición, recepción, pago, anulación): compras, stock, cuentas e Inicio. */
export function invalidarPorCambioDeCompra(queryClient: Qc): Promise<void> {
  return juntar(efectosDeCambioDeCompra(queryClient), marcarViejoElCatalogoDeVenta(queryClient))
}

/** Lo que mueve una compra, sin tocar el catálogo completo: es la regla del aviso en vivo (ver `efectosDeCambioDeVenta`). */
function efectosDeCambioDeCompra(queryClient: Qc): Promise<void> {
  return juntar(
    refrescar(queryClient, comprasKeys.all, inicioKeys.all),
    invalidarStock(queryClient),
    invalidarCuentasYDeudas(queryClient),
  )
}

/** Borradores automáticos de la compra del usuario. */
export function invalidarBorradoresDeCompra(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, comprasKeys.borradoresMios())
}

// ── Socios, usuarios, calendario y avisos ────────────────────────────────────

/** Cambió un socio (datos, estado, vendedor, direcciones de entrega): listas, ficha, cuentas y direcciones. */
export function invalidarPorCambioDeSocio(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, sociosKeys.all, cuentasKeys.all, direccionesEntregaKeys.all)
}

/** Un usuario: su ficha y el listado. Sin id, solo el listado. */
export function invalidarUsuarios(queryClient: Qc, userId?: string): Promise<void> {
  return refrescar(queryClient, ...(userId ? [adminKeys.user(userId)] : []), adminKeys.allUsers)
}

/** Eventos del calendario. Con `soloSemanas` no se vuelve a pedir la ficha de un evento (el que se acaba de borrar ya no existe). */
export function invalidarCalendario(queryClient: Qc, soloSemanas = false): Promise<void> {
  return queryClient.invalidateQueries({
    queryKey: calendarioKeys.all,
    predicate: (q) => !soloSemanas || q.queryKey[1] !== 'evento',
  })
}

/** La bandeja, el contador y las preferencias de avisos. */
export function invalidarNotificaciones(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, notificacionesKeys.all)
}

/** Solo las preferencias de avisos. */
export function invalidarPreferenciasDeAvisos(queryClient: Qc): Promise<void> {
  return refrescar(queryClient, notificacionesKeys.preferencias())
}

// ── Aviso en vivo del backend ────────────────────────────────────────────────

/** Los `tipo` que manda el backend en `EntidadCambio` (contrato "Aviso de cambios en vivo"). */
export type TipoDeEntidad =
  | 'venta'
  | 'socio'
  | 'producto'
  | 'stock'
  | 'hojaRuta'
  | 'compra'
  | 'pago'
  | 'caja'
  | 'tesoreria'
  | 'cheque'
  | 'rendicion'
  | 'transferencia'
  | 'pedidoTransferencia'
  | 'listaPrecios'

type Regla = (queryClient: Qc, id?: string | null) => Promise<void>

const REGLA_POR_ENTIDAD: Record<TipoDeEntidad, Regla> = {
  venta: efectosDeCambioDeVenta,
  socio: invalidarPorCambioDeSocio,
  producto: invalidarProductosYCatalogo,
  stock: invalidarStock,
  hojaRuta: invalidarPorCambioDeHojaDeRuta,
  compra: efectosDeCambioDeCompra,
  // Cobros y pagos a proveedores: mueven cuentas, deudas, caja, tesorería, ventas y compras.
  pago: invalidarPorMovimientoDeDinero,
  caja: invalidarCaja,
  tesoreria: invalidarTesoreria,
  // Mobile no tiene cartera de cheques: un cheque mueve lo que ve la tesorería.
  cheque: invalidarTesoreria,
  rendicion: invalidarPorRendicion,
  // Transferencia de stock entre depósitos y su pedido (AvisoDeCambio.cs): mobile no tiene sus listas, solo el stock que mueven.
  transferencia: invalidarStock,
  pedidoTransferencia: invalidarStock,
  // Las listas de precios cuelgan del catálogo (`catalogoKeys.all`) y cambian los precios de productos y stock.
  listaPrecios: invalidarProductosYCatalogo,
}

/**
 * Puerta única del aviso en vivo: `{ tipo, id }` del evento del backend llega acá y se aplica la
 * misma regla que si el cambio lo hubiera hecho esta pantalla. `id: null` es "todo ese tipo". Un tipo
 * que esta app no conoce (backend más nuevo) no hace nada: la vuelta a la pantalla lo refresca.
 */
export function invalidarPorEntidad(queryClient: Qc, tipo: string, id?: string | null): Promise<void> {
  const regla = (REGLA_POR_ENTIDAD as Record<string, Regla | undefined>)[tipo]
  return regla ? regla(queryClient, id ?? undefined) : Promise.resolve()
}

/**
 * Un lote de avisos (el backend los junta cada ~300 ms). Descarta lo que no tiene forma de aviso y
 * los repetidos, y aplica cada uno por `invalidarPorEntidad`.
 *
 * `seEditaAca`: si esa venta es la que se está editando en esta pantalla. Su aviso no vuelve a pedir nada ahora
 * (`marcarPorCambioDeVenta`); el de otra venta, o uno sin id, sigue la regla de siempre.
 */
export async function invalidarPorAvisos(
  queryClient: Qc,
  avisos: unknown,
  seEditaAca: (ventaId: string) => boolean = () => false,
): Promise<void> {
  if (!Array.isArray(avisos)) return
  const vistos = new Set<string>()
  const efectos: Promise<void>[] = []
  for (const aviso of avisos) {
    if (!aviso || typeof aviso !== 'object') continue
    const { tipo, id } = aviso as { tipo?: unknown; id?: unknown }
    if (typeof tipo !== 'string') continue
    const idValido = typeof id === 'string' && id ? id : undefined
    const llave = `${tipo}|${idValido ?? ''}`
    if (vistos.has(llave)) continue
    vistos.add(llave)
    const esLaPropia = tipo === 'venta' && idValido !== undefined && seEditaAca(idValido)
    efectos.push(esLaPropia ? marcarPorCambioDeVenta(queryClient) : invalidarPorEntidad(queryClient, tipo, idValido))
  }
  await juntar(...efectos)
}
