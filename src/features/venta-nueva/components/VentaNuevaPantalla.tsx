import { METODO_ENTREGA } from '@/features/ventas/lib/venta-form-retiro'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BackHandler, Pressable, Text, View } from 'react-native'
import { EstadoDeConsulta } from '@/core/ui/estados/EstadoDeConsulta'
import { useRouter } from 'expo-router'
import { avisar } from '@/core/avisos/avisar'
import { Plus, Trash2 } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, Notice, TopBar, formatImporte } from '@/core/ui/fw'
import type { CatalogoStockItem } from '@/libs/api-client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { hasCapability } from '@/core/auth/lib/capabilities'
import type { TipoDocumento } from '@/features/clientes/components/SeleccionarClienteSheet'
import { aElegido, leerRecientes, type ClienteElegido } from '@/features/clientes/lib/recientes'
import { useSocio } from '@/libs/api-client/socios'
import { borrarBorrador, guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { useTecladoVisible } from '@/core/utils/useTecladoVisible'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import { useVentaEnEdicion } from '@/core/realtime/ventaEnEdicion'
import type { ResumenDeBorrador } from '@/core/borradores/salidaConTrabajo'
import { direccionDeEntrega } from '@/core/utils/cliente'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { useCabeceraVenta } from '../hooks/useCabeceraVenta'
import { useConfirmarVenta } from '../hooks/useConfirmarVenta'
import { exigirJornada } from '@/features/jornada/lib/exigirJornada'
import { leerCarritoSinBorrador, restaurarCarritoSinBorrador, useBorradorVenta, type CarritoSinBorrador } from '../hooks/useBorradorVenta'
import { useComisionEstimada } from '../hooks/useComisionEstimada'
import { aAutoguardado } from '../lib/payload'
import { useTotalConIva } from '../hooks/useTotalConIva'
import { MOTIVO_CALCULANDO_IVA } from './TotalConIvaVista'
import { useDepositoDeVenta, useDepositoElegidoStore } from '../hooks/useDepositoDeVenta'
import { avisosVenta, superaElTope, totalesEstimados, type YaReservadas } from '../lib/avisos'
import { mostrarNumero } from '../lib/linea'
import type { LineaCarrito } from '../lib/carrito'
import { useLoQueLlevo } from '../hooks/useLoQueLlevo'
import { CatalogoVenta } from './CatalogoVenta'
import { CantidadOfertaPantalla } from './CantidadOfertaPantalla'
import { CreditoDeudaVenta } from './CreditoDeudaVenta'
import { PasosVenta } from './PasosVenta'
import { ClienteDeLaVenta, ClienteEnLaBarra } from './ClienteDeLaVenta'
import { RevisarVenta } from './RevisarVenta'
import { lineasSinStockDirecta } from '../lib/ventaDirecta'
import { ConFactura, MOTIVO_PRESUPUESTO_SOBRE_TOPE } from './ConFactura'
import { DescuentoGeneralSheet } from './DescuentoGeneralSheet'
import { NuevaVentaInicio } from './NuevaVentaInicio'
import { EditarLineaSheet } from './EditarLineaSheet'
import { CabeceraVenta } from './CabeceraVenta'
import { FraganciasSheet } from './FraganciasSheet'
import { useCatalogoVenta } from '../hooks/useCatalogoVenta'
import { useStockVivoVenta } from '../hooks/useStockVivoVenta'
import { conStockFresco } from '../lib/avisoStockVivo'
import { useVentaCargada } from '../hooks/useVentaCargada'
import type { VentaCargada } from '../lib/hidratar'
import { tieneClaveDeVenta, ventaDelBorrador } from '../lib/claveDeVenta'
import { CLAVE_VENTA_EN_CURSO, olvidarVentaEnCurso, pudoVenderse, suscribirDescarte, type VentaEnCurso } from '../lib/ventaEnCurso'
import { CATALOGO_DE_ERRORES } from '@/libs/api-client/generated/codigos-error'

export { CLAVE_VENTA_EN_CURSO }
export const RUTA_VENTA_NUEVA = '/(tabs)/ventas/nueva'
const PUEDE_SER_VENTA = 'Este borrador se cerró y puede que ya sea una venta. Buscala en Ventas antes de cargarla de nuevo.'

export type AbrirVenta =
  /** Un borrador de la pestaña Borradores: sigue autoguardándose como pedido o presupuesto. */
  | { modo: 'retomar'; ventaId: string; tipo: TipoDocumento }
  /** Una venta Pendiente o Confirmada: sin autoguardado; se guarda con PUT y la versión. */
  | { modo: 'editar'; ventaId: string }
  /** Una venta como punto de partida: borrador nuevo para el mismo cliente, con los precios de hoy. */
  | { modo: 'duplicar'; ventaId: string }

interface Props {
  abrir?: AbrirVenta
  /** `?clienteId=`: el cliente ya elegido (Vender de nuevo, Buscar, la ficha): se salta la lista y se llega al catálogo. */
  clienteId?: string
  /** Identidad de lo que se le pidió a la ruta: cada navegación trae otra, aunque pida lo mismo que la anterior. */
  pedido?: unknown
  /** La venta quedó grabada (o en la cola sin señal): la ruta descarta esta pantalla y abre una limpia para la siguiente. */
  alTerminar?: () => void
  /** La pantalla está a la vista (el menú lateral la deja montada): solo entonces el atrás de Android retrocede un paso. */
  activa?: boolean
}

/**
 * Las vistas de la venta tras elegir el cliente: el catálogo (paso 2, donde se arma), el carrito (paso 3: solo las
 * líneas y el descuento general) y la entrega y facturación (paso 4: operación, fecha, factura, flete, total y confirmar).
 */
type VistaVenta = 'catalogo' | 'carrito' | 'entrega'

/**
 * Venta nueva en cuatro pasos: Cliente (elegirlo crea el borrador en el servidor y desde ahí se autoguarda), Productos
 * (el catálogo, donde se arma), Carrito ("Ver carrito": las líneas) y Entrega ("Continuar a entrega": cabecera, factura, total y
 * confirmar, que lleva a la pantalla de venta guardada). El paso no se guarda en el borrador: una venta que se abre
 * (retomar, editar, duplicar) arranca en el carrito, como antes arrancaba en la revisión.
 */
export function VentaNuevaPantalla(props: Props = {}) {
  const { activa = true, pedido, abrir, clienteId } = props
  // Cuando su borrador se descarta, la pantalla se monta de cero acá y no por la ruta (`alTerminar`): puede estar montada
  // en el cajón detrás de otra, y desde ahí la ruta no la puede renovar.
  const [suelta, setSuelta] = useState<{ vez: number; pedido: unknown; aviso?: string } | null>(null)
  // El último pedido y no el del render en que se armó `alSoltar`: lo llaman efectos que corren una sola vez.
  const pedidoActual = useRef(pedido)
  useEffect(() => { pedidoActual.current = pedido }, [pedido])
  const alSoltar = useCallback((aviso?: string) => setSuelta((s) => ({ vez: (s?.vez ?? 0) + 1, pedido: pedidoActual.current, aviso })), [])
  // El aviso se dice una vez: al irse de la pantalla ya no está.
  useEffect(() => { if (!activa) setSuelta((s) => (s?.aviso ? { ...s, aviso: undefined } : s)) }, [activa])
  // Ya suelta, lo que pedía abrir la ruta era el borrador descartado: arranca una venta vacía, hasta que la ruta pida abrir
  // algo de nuevo (puede ser lo mismo: «Vender» al mismo cliente).
  const pideAbrir = !!(abrir || clienteId) && suelta?.pedido !== pedido
  return suelta && !pideAbrir
    ? <VentaEnPantalla key={suelta.vez} {...props} abrir={undefined} clienteId={undefined} desdeCero avisoDeInicio={suelta.aviso} alSoltar={alSoltar} />
    : <VentaEnPantalla key={suelta ? `${suelta.vez}-pedido` : 0} {...props} alSoltar={alSoltar} />
}

interface PropsEnPantalla extends Props {
  /** No retoma la venta que quedó a medias. */
  desdeCero?: boolean
  /** Por qué arranca vacía (el borrador que tenía se descartó). */
  avisoDeInicio?: string
  /** El borrador de esta pantalla se descartó: se la reemplaza por una venta vacía. */
  alSoltar: (aviso?: string) => void
}

function VentaEnPantalla({ abrir, clienteId, alTerminar, activa = true, desdeCero = false, avisoDeInicio, alSoltar }: PropsEnPantalla) {
  const c = useColors()
  const router = useRouter()
  // `cliente`: el de la venta, desde que se elige (o se abre una venta); sin cliente no hay catálogo.
  const [cliente, setCliente] = useState<ClienteElegido | null>(null)
  // La venta que dejaste a medias (con borrador en el servidor) vuelve sola, como un borrador retomado; no al abrir una venta ni con cliente de antemano.
  const [enCurso, setEnCurso] = useState<VentaEnCurso | null>(() => (abrir || clienteId || desdeCero ? null : leerBorrador<VentaEnCurso>(CLAVE_VENTA_EN_CURSO)?.valor ?? null))
  const [tipo, setTipo] = useState<TipoDocumento>('Pedido')
  // Una venta nueva se arma en el catálogo; las que se abren arrancan en el carrito.
  const [vista, setVista] = useState<VistaVenta>(abrir || enCurso ? 'carrito' : 'catalogo')
  const { lineas: lineasCarrito, vaciar, reemplazar, quitar } = useCarritoVenta()
  const verCantidades = hasCapability(useAuthStore((s) => s.user?.permissions), 'CAP_VER_CANTIDADES_STOCK')
  const venderSinStock = hasCapability(useAuthStore((s) => s.user?.permissions), 'CAP_VENDER_SIN_STOCK')
  // Las líneas guardan la fila del catálogo de cuando se cargaron: lo que se ve y se confirma lleva el stock vivo.
  const { productos: catalogoVenta, cargado: catalogoCargado, isLoading: catalogoCargando, truncado: catalogoTruncado } = useCatalogoVenta('')
  const lineas = useMemo(() => conStockFresco(lineasCarrito, catalogoVenta), [lineasCarrito, catalogoVenta])
  const user = useAuthStore((s) => s.user)
  const depositoId = useDepositoDeVenta()
  const elegirDeposito = useDepositoElegidoStore((s) => s.elegir)
  // Una venta nueva vacía (sin cliente ni borrador) sigue al depósito de la sesión: la pantalla puede quedar montada en
  // el cajón mientras se cambia en Inicio. Se fija al crear el borrador (`empezar`). Al abrir y al cerrar se suelta;
  // una venta que se abre toma el suyo, más abajo.
  useEffect(() => { elegirDeposito(null); return () => elegirDeposito(null) }, [elegirDeposito])
  // El descuento general siempre es un número válido (0 a 100): se cambia en la hoja "Descuento a toda la venta".
  const [descuentoValido, setDescuentoValido] = useState(0)
  const [descGeneral, setDescGeneral] = useState(false)
  // Preselección por `?clienteId=`: se trae la ficha una vez y se empieza la venta con ese cliente.
  const preseleccion = useSocio(abrir ? '' : clienteId ?? '')
  // Una sola vez: si después vuelve a la lista con la flecha, no se la elige de nuevo.
  const preseleccionado = useRef(false)
  // MR-02: el carrito de una venta nueva que se armó sin señal antes de que naciera su borrador (la app se cerró en ese
  // rato). Se lee una vez al abrir una venta nueva sin cliente de antemano; se restaura cuando hay ficha del cliente y
  // catálogo (sin catálogo no se sabe qué productos siguen: se espera, no se saca nada).
  const [aRestaurar, setARestaurar] = useState<CarritoSinBorrador | null>(() => (abrir || clienteId || enCurso ? null : leerCarritoSinBorrador()))
  const socioARestaurar = useSocio(aRestaurar?.clienteId ?? '')
  // Sin señal la ficha puede no estar en el teléfono: el cliente sale de los recientes (se guardó al elegirlo) o de
  // elegirlo de nuevo a mano en la lista.
  const [elegidoAMano, setElegidoAMano] = useState<ClienteElegido | null>(null)
  const clienteGuardado = !aRestaurar ? null
    : socioARestaurar.data ? aElegido(socioARestaurar.data)
    : leerRecientes(user?.id).find((r) => r.id === aRestaurar.clienteId) ?? (elegidoAMano?.id === aRestaurar.clienteId ? elegidoAMano : null)
  // Cuántos productos se sacaron al restaurar (null: no se restauró nada); se avisa en el carrito.
  const [restaurada, setRestaurada] = useState<{ faltan: number } | null>(null)
  const [crearRestaurada, setCrearRestaurada] = useState<{ carritoId?: string } | null>(null)
  const cab = useCabeceraVenta(tipo, abrir?.modo !== 'editar', cliente?.id, abrir?.modo !== 'editar')
  const tope = user?.maxDescuentoPorcentaje ?? 0
  const exento = hasCapability(user?.permissions, 'CAP_EXENTO_TOPE_DESCUENTO')
  const paraGuardar = aAutoguardado(lineas, descuentoValido, cab.cabecera)
  // Pedido sobre el tope (el del perfil rige también a quien está exento): con un servidor que no guarda el tipo
  // del borrador, éste (Presupuesto allá) guarda hasta el tope y lo demás va al confirmar (ver useBorradorVenta).
  const b = useBorradorVenta(paraGuardar, tipo === 'Pedido' ? tope : 0, lineas, cliente ? { clienteId: cliente.id, tipoOperacion: tipo } : undefined)
  useVentaEnEdicion(activa ? b.borrador?.id : undefined)
  const comision = useComisionEstimada(lineas, descuentoValido, cab.cabecera.flete, cab.porcentajeCedido)
  const [edicion, setEdicion] = useState<{ ventaId: string; version: number; codigo: string } | null>(null)
  // Editar: lo que la venta ya tenía por producto. El servidor ya lo descontó del `disponible`; sin esto la revisión avisa de más.
  const [yaReservadas, setYaReservadas] = useState<YaReservadas | undefined>(undefined)
  const abrirEf: AbrirVenta | undefined = abrir ?? (enCurso ? { modo: 'retomar', ventaId: enCurso.ventaId, tipo: enCurso.tipo } : undefined)
  // La vista previa del servidor: motivos de autorización y, con factura, el total con IVA (también al editar, solo para mostrarlo).
  const { vistaPrevia, totalConIva, reintentar: reintentarTotal } = useTotalConIva({
    cliente, esPedido: tipo === 'Pedido', lineas, descuentoGeneral: descuentoValido, cabecera: cab.cabecera, depositoId,
    porcentajeCedido: cab.porcentajeCedido, habilitado: !cab.fleteInvalido && !cab.cesionError,
  })
  const soltarSalida = useRef<() => void>(() => undefined)
  const conf = useConfirmarVenta({
    clienteId: cliente?.id ?? '', cliente, esPedido: tipo === 'Pedido', lineas, descuentoGeneral: descuentoValido, cabecera: cab.cabecera,
    porcentajeCedido: cab.porcentajeCedido, borrador: b, alGuardar: () => { soltarSalida.current(); borrarBorrador(CLAVE_VENTA_EN_CURSO); vaciar(); alTerminar?.() }, edicion,
    totalConIva: edicion ? undefined : totalConIva, alCambiarElTotal: reintentarTotal,
  })
  // Con factura no se manda sin el total del servidor: se espera el cálculo, y si falló con red se reintenta (sin red sigue como siempre).
  // Solo el Pedido manda el total esperado; el Presupuesto se guarda sin él y no espera el cálculo.
  const esperaElIva = !edicion && tipo === 'Pedido' && (totalConIva.estado === 'calculando' || (totalConIva.estado === 'error' && !totalConIva.sinSenal))
  // El puntero a la venta con borrador en el servidor: al volver a la pantalla se retoma (se borra al descartar o al grabarla).
  useEffect(() => { if (b.borrador && !edicion) guardarBorrador<VentaEnCurso>(CLAVE_VENTA_EN_CURSO, { ventaId: b.borrador.id, tipo }) }, [b.borrador?.id, tipo, edicion]) // eslint-disable-line react-hooks/exhaustive-deps
  // Con productos cargados, irse pregunta siempre «¿Querés guardar antes de salir?». Guardar sube lo pendiente y deja el
  // puntero (el carrito sin borrador ya está en el teléfono); Descartar borra el borrador. Editar una venta ya grabada no usa borrador.
  const limpiarPantalla = () => {
    borrarBorrador(CLAVE_VENTA_EN_CURSO)
    setEnCurso(null)
    vaciar()
    // La pantalla vive en el cajón y no se desmonta al salir: lo que tenía (cliente, paso, tipo) se suelta acá, y la
    // ruta la monta de cero (`alTerminar`), así volver a abrirla parte vacía en el paso 1.
    setCliente(null)
    setVista('catalogo')
    setTipo('Pedido')
    alTerminar?.()
  }
  const descartarTodo = async () => {
    await b.descartar()
    limpiarPantalla()
  }
  // Con el cliente y ningún producto no hay nada que guardar: se sale sin preguntar y sin dejar un borrador en 0. Al
  // duplicar, los productos que todavía no entraron cuentan como cargados.
  const salirSinProductos = () => {
    if (useCarritoVenta.getState().lineas.length > 0 || aDuplicar) return false
    b.soltarVacio()
    limpiarPantalla()
    return true
  }
  const guardarParaDespues = async () => {
    if (!b.borrador) return
    await b.flush()
    // Al guardar pudo cambiar de borrador (el que tenía estaba descartado).
    const ventaId = b.idVigente()
    if (ventaId) guardarBorrador<VentaEnCurso>(CLAVE_VENTA_EN_CURSO, { ventaId, tipo })
  }
  // Lo que muestra el aviso de salida: el cliente (por su dirección de entrega), los productos y el total estimado (el mismo que el pie).
  const resumenDeLaVenta = (): ResumenDeBorrador => ({
    etiqueta: `Venta · ${tipo}`,
    principal: cliente ? direccionDeEntrega(cliente) : undefined,
    detalle: lineas.length > 0 ? `${lineas.length} ${lineas.length === 1 ? 'producto' : 'productos'}` : undefined,
    monto: lineas.length > 0 ? totalesEstimados(lineas, descuentoValido, cab.cabecera.flete).total : undefined,
    retomaEn: 'Ventas',
  })
  const salida = useCambiosSinGuardar(lineas, {
    activo: !edicion && abrirEf?.modo !== 'editar', hayDatos: lineas.length > 0 || !!cliente, ruta: RUTA_VENTA_NUEVA,
    borrador: { guardar: guardarParaDespues, descartar: descartarTodo, resumen: resumenDeLaVenta, salirSinPreguntar: salirSinProductos },
    atrasInterno: () => atrasDentroDeLaVenta(),
  })
  soltarSalida.current = salida.soltar
  // `editando`: una fragancia suelta, que se edita en el detalle (tope por stock); el resto va a la pantalla de oferta.
  const [editando, setEditando] = useState<LineaCarrito | null>(null)
  // `oferta`: el producto abierto en "Cantidad y oferta"; con línea en el carrito es una edición, sin ella un alta.
  const [oferta, setOferta] = useState<CatalogoStockItem | null>(null)
  const [fragancias, setFragancias] = useState<string | null>(null)
  // El teclado abierto por el buscador del catálogo se queda con el alto: el encabezado se achica, pero nada se desmonta.
  const [buscando, setBuscando] = useState(false)
  const tecladoVisible = useTecladoVisible()
  const compacto = buscando && tecladoVisible
  const stockVivo = useStockVivoVenta(lineas)
  const conLoVivo = (l: LineaCarrito | null) => (l ? lineas.find((x) => x.productoId === l.productoId) ?? l : null)
  // Una fragancia suelta se edita en el detalle; cualquier otra línea o producto, en la pantalla de oferta.
  const editarLinea = (l: LineaCarrito) => (l.producto.productoPadreId ? setEditando(l) : setOferta(l.producto))
  const ofertaVivo = oferta ? catalogoVenta.find((p) => p.id === oferta.id) ?? oferta : null
  const llevo = useLoQueLlevo(cliente?.id)
  const volver = { kind: 'atras' as const, onPress: () => salida.atras(() => router.back()) }
  // Sin productos no hay entrega: el paso 4 no se muestra aunque la vista lo pida (se vació el carrito).
  const vistaActual: VistaVenta = vista === 'entrega' && lineas.length === 0 ? 'carrito' : vista
  // El atrás de Android va un paso atrás, igual que la flecha de la barra; donde la flecha sale de la venta (el
  // cliente, el catálogo de una venta nueva, el carrito de una abierta) `useCambiosSinGuardar` pregunta si hay
  // datos y, si no, sale como siempre.
  function atrasDentroDeLaVenta(): boolean {
    if (!activa || !cliente) return false
    if (vistaActual === 'entrega') { setVista('carrito'); return true }
    if (vistaActual === 'carrito' && !abrirEf) { setVista('catalogo'); return true }
    if (vistaActual === 'catalogo' && abrirEf) { setVista('carrito'); return true }
    return false
  }
  // Este oyente y el de `useCambiosSinGuardar` (que llama a lo mismo por `atrasInterno`) atienden el mismo atrás: el
  // sistema le da el botón al último registrado, así que el paso atrás no depende de quién se anotó después.
  useEffect(() => {
    const oyente = BackHandler.addEventListener('hardwareBackPress', atrasDentroDeLaVenta)
    return () => oyente.remove()
  }, [activa, cliente, vistaActual, !!abrirEf]) // eslint-disable-line react-hooks/exhaustive-deps

  // Elegir el cliente arranca la venta: crea el borrador del tipo elegido y abre el catálogo.
  const [arrancarDelUltimo, setArrancarDelUltimo] = useState(false)
  const empezar = (elegido: ClienteElegido, opciones?: { delUltimo?: boolean }) => {
    // El mismo cliente de lo guardado, con el catálogo a mano: vuelve lo guardado (no una venta vacía).
    if (aRestaurar?.clienteId === elegido.id && catalogoCargado) return setElegidoAMano(elegido)
    // Otro cliente deja de lado lo guardado (el borrador nuevo lo reemplaza).
    setARestaurar(null)
    setArrancarDelUltimo(!!opciones?.delUltimo)
    setCliente(elegido)
    setVista('catalogo')
    // Desde acá la venta tiene borrador: queda en el depósito con el que nace (el de la sesión, si no eligió otro), y
    // cambiar la sesión en Inicio ya no la mueve (S8; la web lo fija igual al tener identidad, venta-form.tsx).
    if (useDepositoElegidoStore.getState().elegido === null) elegirDeposito(depositoId)
    void b.crear(elegido.id, tipo)
  }
  // Paso 1: un pedido pide la jornada antes de arrancar (S1), sin crear borrador y con lo elegido en pantalla; un
  // presupuesto sigue de largo. Volver a lo guardado en el teléfono es retomar: lo frena recién confirmar un pedido.
  const elegirEnPaso1 = (elegido: ClienteElegido, opciones?: { delUltimo?: boolean }) => {
    const vuelveLoGuardado = aRestaurar?.clienteId === elegido.id && catalogoCargado
    if (tipo === 'Pedido' && !vuelveLoGuardado && !exigirJornada()) return
    empezar(elegido, opciones)
  }
  useEffect(() => {
    if (!preseleccion.data || preseleccionado.current) return
    preseleccionado.current = true
    empezar(aElegido(preseleccion.data))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per preselection, guarded by the ref
  }, [preseleccion.data])

  // El carrito es de esta pantalla: se suelta al irse (lo cargado ya quedó en el borrador del servidor o en el teléfono), no al
  // abrirse. Vaciarlo al montar borraba la venta de quien volvía, y una copia vieja de la pantalla autoguardaba el carrito vacío.
  useEffect(() => vaciar, [vaciar])

  // Abrir una venta del servidor (retomar, editar o duplicar): lo que tiene pasa a la pantalla.
  const [abierta, setAbierta] = useState(false)
  const cargada = useVentaCargada(abrirEf?.ventaId, !abierta)
  const [aDuplicar, setADuplicar] = useState<VentaCargada | null>(null)
  const aplicar = (d: Pick<VentaCargada, 'lineas' | 'descuentoGeneral' | 'cabecera'>, cabecera = d.cabecera, proponerFecha = true, conFacturaDeLaVenta = false) => {
    useCarritoVenta.setState({ lineas: d.lineas })
    setDescuentoValido(d.descuentoGeneral)
    cab.hidratar(cabecera, proponerFecha, conFacturaDeLaVenta)
  }
  // Retomar un borrador que ya no está activo (descartado desde otro lado, por la limpieza de 48 h o porque ya es una venta): no se
  // abre, se olvida y arranca una venta vacía. Si lo abrió el vendedor, se le dice; si volvía solo, únicamente cuando tenía productos.
  // Si se llegó a confirmar y no se supo cómo terminó, se dice siempre y se lo manda a buscarla. La clave no se suelta: es de ese
  // borrador, que no se puede volver a confirmar, así que el aviso sigue igual si lo abre otra vez, y vence sola a los 7 días.
  const descartada = abrirEf?.modo === 'retomar' && !abierta ? cargada.inactiva : null
  useEffect(() => {
    if (!descartada || !abrirEf) return
    olvidarVentaEnCurso(abrirEf.ventaId)
    const pudoGrabarse = pudoVenderse(abrirEf.ventaId) || tieneClaveDeVenta(ventaDelBorrador(abrirEf.ventaId))
    alSoltar(pudoGrabarse ? PUEDE_SER_VENTA : abrir ? CATALOGO_DE_ERRORES.VentaBorradorDescartado.mensaje
      : descartada.conProductos ? 'El borrador anterior se descartó. Empezá una venta nueva.' : undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot: `alSoltar` replaces this screen
  }, [descartada])
  // Descartado desde la lista de Borradores con esta pantalla montada: se suelta. Cerrar el autoguardado evita que el último
  // guardado al desmontarse lo busque.
  const idEnPantalla = b.borrador?.id ?? (abrirEf?.modo === 'retomar' && !abierta ? abrirEf.ventaId : undefined)
  useEffect(() => suscribirDescarte((ventaId) => {
    if (idEnPantalla?.toLowerCase() !== ventaId) return
    // `idVigente` y no `b.borrador`: esto se anota con el id, antes de que la pantalla termine de tomar el borrador.
    if (b.idVigente()) b.cerrar()
    alSoltar()
  }), [idEnPantalla]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const d = cargada.datos
    if (!abrirEf || !d || abierta || descartada) return
    setAbierta(true)
    setCliente(d.cliente)
    // Retomar, editar y duplicar siguen en el depósito de la venta: stock, disponibilidad y confirmación no discrepan.
    if (d.depositoId) elegirDeposito(d.depositoId)
    if (abrirEf.modo === 'retomar') {
      aplicar(d)
      setTipo(abrirEf.tipo)
      b.retomar(abrirEf.ventaId, d.version)
    } else if (abrirEf.modo === 'editar') {
      // Una venta guardada sin fecha no recibe una que el vendedor no eligió.
      aplicar(d, d.cabecera, false, true)
      setTipo(d.tipo)
      setEdicion({ ventaId: abrirEf.ventaId, version: d.version, codigo: d.codigo })
      setYaReservadas(Object.fromEntries(d.lineas.map((l) => [l.productoId, l.cantidad])))
    } else {
      // Duplicar: primero el borrador nuevo; las líneas entran cuando existe, así se autoguardan en él.
      setTipo(d.tipo)
      setADuplicar(d)
      void b.crear(d.cliente.id, d.tipo)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot per opened sale, guarded by `abierta`
  }, [abrirEf, cargada.datos, abierta])
  useEffect(() => {
    if (!aDuplicar || (!b.borrador && !b.errorAlCrear)) return
    // La fecha de entrega no se copia: se propone el próximo día hábil.
    aplicar(aDuplicar, { ...aDuplicar.cabecera, fecha: null })
    setADuplicar(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot once the draft exists or failed
  }, [aDuplicar, b.borrador, b.errorAlCrear])

  // MR-02: lo guardado vuelve con el cliente, la cabecera y las líneas que siguen en el catálogo; después se vuelve a
  // pedir el borrador (en el render siguiente, para que `crear` guarde el carrito ya restaurado y no uno vacío).
  useEffect(() => {
    const g = aRestaurar
    if (!g || cliente || !clienteGuardado || !catalogoCargado) return
    setARestaurar(null)
    const r = restaurarCarritoSinBorrador(g, catalogoVenta, catalogoTruncado)
    aplicar(r)
    setTipo(g.tipoOperacion)
    if (g.depositoId) elegirDeposito(g.depositoId)
    setCliente(clienteGuardado)
    setVista('carrito')
    setRestaurada({ faltan: r.faltan })
    setCrearRestaurada({ carritoId: g.carritoId })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot, guarded by `aRestaurar`
  }, [aRestaurar, cliente, clienteGuardado?.id, catalogoCargado, catalogoVenta, catalogoTruncado])
  useEffect(() => {
    if (!crearRestaurada || !cliente) return
    setCrearRestaurada(null)
    void b.crear(cliente.id, tipo, undefined, crearRestaurada.carritoId)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot after the restored cart is on screen
  }, [crearRestaurada, cliente])

  if (abrirEf && !abierta) {
    const titulo = abrirEf.modo === 'retomar' ? 'Retomar borrador' : abrirEf.modo === 'editar' ? 'Editar venta' : 'Duplicar venta'
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title={titulo} leading={volver} />
        <View style={{ padding: space[4] }}>
          {cargada.error ? (
            <View style={{ gap: space[3] }}>
              <Notice tone="peligro">{cargada.error}</Notice>
              <Button label="Reintentar" variant="secundario" onPress={cargada.reintentar} />
              {enCurso && !abrir ? <Button label="Empezar otra venta" variant="secundario" onPress={() => { borrarBorrador(CLAVE_VENTA_EN_CURSO); setEnCurso(null) }} /> : null}
            </View>
          ) : <EstadoDeConsulta cargando tituloError="No pudimos cargar la venta" tituloVacio="" />}
        </View>
      </View>
    )
  }

  if (!cliente) {
    return (
      <NuevaVentaInicio
        aviso={avisoDeInicio}
        cargandoCliente={(!!clienteId && !preseleccionado.current && !preseleccion.isError) || (!!aRestaurar && ((!clienteGuardado && socioARestaurar.isLoading) || catalogoCargando))}
        tipo={tipo}
        onTipo={setTipo}
        onElegir={elegirEnPaso1}
        onNuevoCliente={() => router.push('/(tabs)/socios/nuevo' as never)}
        onVolver={() => router.back()}
      />
    )
  }

  const descartar = () => avisar('¿Descartar el borrador?', 'Se borra lo cargado en esta venta.', [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: 'Descartar',
      style: 'destructive',
      onPress: () => descartarTodo().then(() => router.back(), () =>
        avisar('No se pudo descartar el borrador', 'Probá de nuevo; si no, se descarta solo a las 48 h sin cambios.')),
    },
  ])
  const aviso = b.errorAlCrear ? `${b.errorAlCrear} La venta se puede seguir armando, pero no se guarda sola.`
    : b.estado === 'error' || b.estado === 'conflicto' ? b.motivo : null
  // Venta directa: lo que no hay no se puede llevar ahora (no queda por autorizar como una venta común).
  const directaSinStock = cab.ventaDirecta.activa && lineasSinStockDirecta(lineas, verCantidades, yaReservadas).length > 0
  // El destino se elige entre las direcciones del cliente: sin ellas cargadas no se confirma (retiro y venta directa no llevan dirección).
  const direccionPendiente = !cab.ventaDirecta.activa && cab.cabecera.metodoEntrega !== METODO_ENTREGA.RetiroEnLocal && (cab.direccion.cargando || cab.direccion.error)
  const avisos = avisosVenta(lineas, { tipo, tope, exento, descuentoGeneral: descuentoValido, verCantidades, venderSinStock, yaReservadas })
  // La cesión no viaja en el autoguardado (el borrador es Presupuesto); va al confirmar, y siempre a autorización.
  if (cab.porcentajeCedido) avisos.porAutorizar.push('cediste parte de tu comisión')
  // El servidor dice con las reglas del alta si el pedido queda por autorizar y por qué (los 6 motivos,
  // deuda vencida y tope de crédito incluidos) o qué rechazaría (cierre del bloque 9). Sin respuesta,
  // quedan los avisos locales. Mientras se arma no hay justificación de falta de stock: se manda una
  // provisoria para que la falta salga como motivo; la de verdad se pide al confirmar.
  if (Array.isArray(vistaPrevia.data?.motivos) && Array.isArray(vistaPrevia.data?.rechazos) && !edicion && tipo === 'Pedido') {
    avisos.porAutorizar = vistaPrevia.data!.motivos
    avisos.rechazos = vistaPrevia.data!.rechazos
  }
  const superaTope = superaElTope(lineas, descuentoValido, tope, exento)
  // En una venta nueva la flecha del carrito vuelve al catálogo; en las que se abren, sale de la pantalla.
  const volverDelCarrito = abrirEf ? volver : { kind: 'atras' as const, onPress: () => setVista('catalogo') }

  // El estado del autoguardado se ve en las dos vistas: un guardado rechazado o un borrador que no nació no pasan en silencio.
  const avisoDelBorrador = aviso ? (
    <View style={{ padding: space[4], paddingBottom: 0, gap: space[2] }}>
      <Notice tone="peligro">{aviso}</Notice>
      {b.estado === 'error' && b.reintentable ? <Button label="Reintentar" variant="secundario" onPress={b.reintentar} /> : null}
    </View>
  ) : b.reemplazado ? (
    <View style={{ padding: space[4], paddingBottom: 0 }}>
      <Notice tone="info">El borrador anterior se cerró: se descartó o ya es una venta. Lo cargado se guardó en uno nuevo. Fijate en Ventas antes de confirmarlo.</Notice>
    </View>
  ) : null

  const avisoRestaurada = restaurada ? (
    <Notice tone={restaurada.faltan > 0 ? 'advertencia' : 'info'}>
      {`Recuperamos la venta que estabas armando.${restaurada.faltan === 1 ? ' 1 producto ya no está en el catálogo y lo sacamos.'
        : restaurada.faltan > 1 ? ` ${restaurada.faltan} productos ya no están en el catálogo y los sacamos.` : ''}`}
    </Notice>
  ) : null

  // Carrito y entrega de toda venta (nueva, retomada, duplicada o editada; lámina Carrito): las líneas con el stock vuelto a chequear;
  // lo que no es una línea se ajusta desde `ajustes`: en el carrito (paso 3) el descuento general y los avisos de las líneas; en la
  // entrega (paso 4) la entrega (fecha, logística, flete, nota y cesión), Con factura en su interruptor y la comisión.
  // "Confirmar venta" manda la venta (sin segunda hoja); sin stock el servidor lo deja por autorizar, y el botón
  // queda apagado con las mismas guardas de siempre.
  const presupuestoSobreTope = tipo === 'Presupuesto' && superaTope
  const filaAjuste = (rotuloFila: string, valor: string | null, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={rotuloFila} onPress={onPress} android_ripple={{ color: c.border }}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], paddingHorizontal: space[4], borderRadius: radii.tarjetaPlana, backgroundColor: c.surface }}>
      <Text style={{ ...typeScale.cuerpoDestacado, color: c.text, flexShrink: 1 }}>{rotuloFila}</Text>
      {valor ? <Text style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.brandInk, flexShrink: 0 }}>{valor}</Text> : null}
    </Pressable>
  )
  const avisosRechazo = avisos.rechazos.map((r) => <Notice key={r} tone="peligro">{r}</Notice>)
  const ajustesCarrito = (
    <View style={{ gap: space[2] }}>
      <Button label="Agregar productos" variant="secundario" icon={Plus} onPress={() => setVista('catalogo')} />
      {avisoDeInicio && restaurada ? <Notice tone="info">{avisoDeInicio}</Notice> : null}
      {avisoRestaurada}
      {Object.entries(stockVivo.avisos).map(([id, texto]) => <Notice key={id} tone="advertencia" testID={`aviso-stock-${id}`}>{texto}</Notice>)}
      {avisosRechazo}
      {b.retenido && b.borrador ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`El borrador guarda los descuentos hasta tu tope (${mostrarNumero(tope)} %); el resto se guarda al confirmar el pedido.`}</Text> : null}
      {filaAjuste('Descuento a toda la venta', descuentoValido > 0 ? `${mostrarNumero(descuentoValido)} %` : 'Sin descuento', () => setDescGeneral(true))}
    </View>
  )
  const ajustesEntrega = (
    <View style={{ gap: space[2] }}>
      {avisosRechazo}
      <CabeceraVenta cliente={cliente} cab={cab} />
      <ConFactura conFactura={cab.cabecera.conFactura} onChange={cab.setConFactura} lineas={lineas} />
      {comision !== null ? (
        <Text style={{ ...typeScale.secundario, alignSelf: 'flex-start', paddingHorizontal: space[2], borderRadius: radii.pastilla, backgroundColor: c.brandSoft, color: c.brandInk }}>
          {`Tu comisión estimada${cab.comision > 0 ? ` (${mostrarNumero(cab.comision)} %)` : ''} ${formatImporte(comision)}`}
        </Text>
      ) : null}
    </View>
  )
  const enEntrega = vistaActual === 'entrega'
  // El encabezado no cambia de forma de un paso al otro: el paso lo dice la barra de pasos y el cliente va debajo.
  const tituloDeLaVenta = edicion ? `Editar ${tipo.toLowerCase()} ${edicion.codigo}` : 'Nueva venta'
  const vistaCarritoOEntrega = (
    <>
      <TopBar
        lineasMultiples
        title={tituloDeLaVenta}
        leading={enEntrega ? { kind: 'atras', onPress: () => setVista('carrito') } : volverDelCarrito}
        syncLabel={b.etiqueta}
        actions={b.borrador ? [{ icon: Trash2, accessibilityLabel: 'Descartar borrador', onPress: descartar }] : []}
      />
      <ClienteDeLaVenta cliente={cliente} rotulo={tipo === 'Presupuesto' ? 'Presupuesto' : undefined} />
      <PasosVenta paso={enEntrega ? 4 : 3} />
      {avisoDelBorrador}
      <RevisarVenta
        paso={enEntrega ? 'entrega' : 'carrito'}
        onContinuar={() => setVista('entrega')}
        onVolverAlCarrito={() => setVista('carrito')}
        autorizacion={avisos.porAutorizar}
        onEditarProductos={() => setVista('catalogo')}
        cliente={cliente}
        descuentoGeneral={descuentoValido}
        flete={cab.cabecera.flete}
        enviando={conf.enviando}
        error={conf.error}
        onConfirmar={() => conf.confirmar()}
        ventaDirecta={cab.ventaDirecta.activa}
        deshabilitado={cab.fleteInvalido || !!cab.cesionError || presupuestoSobreTope || esperaElIva || directaSinStock || direccionPendiente}
        motivoDeshabilitado={directaSinStock ? 'Sacá los productos sin stock para vender directo.' : presupuestoSobreTope ? MOTIVO_PRESUPUESTO_SOBRE_TOPE : esperaElIva && totalConIva.estado === 'calculando' ? MOTIVO_CALCULANDO_IVA : undefined}
        totalConIva={totalConIva}
        onReintentarTotal={reintentarTotal}
        onEditarLinea={editarLinea}
        onElegirFragancias={setFragancias}
        ajustes={enEntrega ? ajustesEntrega : ajustesCarrito}
        sinEncabezado={!edicion}
        yaReservadas={yaReservadas}
        etiquetaConfirmar={edicion ? 'Guardar cambios' : undefined}
      />
    </>
  )

  // Vista de catálogo: donde se arma la venta de una venta nueva. Con la flecha se sale de la venta.
  // "Ver carrito" (la barra del carrito) lleva al carrito.
  const vistaCatalogo = (
    <>
      {compacto ? null : (
        <TopBar
          title="Nueva venta"
          leading={abrirEf ? { kind: 'atras', onPress: () => setVista('carrito') } : volver}
          lineasMultiples
          campo={<ClienteEnLaBarra cliente={cliente} rotulo={tipo === 'Presupuesto' ? 'Presupuesto' : undefined} paso="Paso 2 de 4" guardado={b.etiqueta} />}
        />
      )}
      {compacto ? null : <CreditoDeudaVenta clienteId={cliente.id} tipo={tipo} />}
      {compacto || !avisoDelBorrador ? null : <View style={{ paddingBottom: space[3] }}>{avisoDelBorrador}</View>}
      <CatalogoVenta compacto={compacto} onBuscando={setBuscando} onVerVenta={() => setVista('carrito')} llevo={llevo} filtroInicialDelUltimo={arrancarDelUltimo} enVivo={stockVivo.enVivo} conexion={stockVivo.conexion} onAbrirOferta={setOferta} />
    </>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {vistaActual === 'catalogo' ? vistaCatalogo : vistaCarritoOEntrega}
      <DescuentoGeneralSheet
        visible={descGeneral}
        valor={descuentoValido}
        lineas={lineas}
        flete={cab.cabecera.flete}
        onClose={() => setDescGeneral(false)}
        onAplicar={(pct) => { setDescuentoValido(pct); setDescGeneral(false) }}
      />
      {ofertaVivo ? (
        <CantidadOfertaPantalla visible producto={ofertaVivo} linea={lineas.find((l) => l.productoId === ofertaVivo.id) ?? null}
          enVivo={stockVivo.enVivo} conexion={stockVivo.conexion} yaReservada={yaReservadas?.[ofertaVivo.id]} llevoAntes={llevo?.get(ofertaVivo.id)} onClose={() => setOferta(null)} onListo={() => setOferta(null)} />
      ) : null}
      {/* Una fragancia suelta se edita en el detalle (tope por stock disponible). */}
      <EditarLineaSheet linea={conLoVivo(editando)} onClose={() => setEditando(null)} descuentoGeneral={descuentoValido}
        onConfirm={(l) => { reemplazar(l); setEditando(null) }} onQuitar={(id) => { quitar(id); setEditando(null) }} />
      <FraganciasSheet padreId={fragancias} onClose={() => setFragancias(null)} llevo={llevo} />
    </View>
  )
}
