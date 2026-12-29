import {
  AlarmClock, ArrowLeftRight, BadgeCheck, Banknote, CalendarClock, CalendarDays, CalendarRange, FileSpreadsheet,
  FileWarning, Landmark, PackageX, Receipt, ShieldAlert, ShieldX, Truck, User, UserCheck, UserPen, UserX,
  Vault, type LucideIcon,
} from 'lucide-react-native'
import type { components } from '@/libs/api-client/generated/schema'
import type { ForwardColors } from '@/libs/theme'

export type TipoNotificacion = components['schemas']['TipoNotificacion']
export type AccionDestino = components['schemas']['AccionDestino']
export type AccionSugerida = components['schemas']['AccionSugeridaDto']

/**
 * Nombre e icono de cada tipo de aviso del servidor (`TipoNotificacion`).
 * `Record` exhaustivo: un tipo nuevo en el contrato sin entrada acá no compila.
 */
export const AVISO_POR_TIPO: Record<TipoNotificacion, { etiqueta: string; Icono: LucideIcon }> = {
  CajaSinCerrar: { etiqueta: 'Caja sin cerrar', Icono: Vault },
  PedidoEditadoPorDeposito: { etiqueta: 'Pedido ajustado por depósito', Icono: PackageX },
  SocioProvisorioPorVencer: { etiqueta: 'Cliente provisorio por vencer', Icono: User },
  SocioDesactivadoAutomaticamente: { etiqueta: 'Cliente desactivado por datos incompletos', Icono: UserX },
  SolicitudCambioSocio: { etiqueta: 'Solicitud de cambio de un socio', Icono: UserPen },
  SolicitudCambioResuelta: { etiqueta: 'Solicitud de cambio resuelta', Icono: UserCheck },
  ImportacionCompletada: { etiqueta: 'Carga masiva terminada', Icono: FileSpreadsheet },
  VentaNoEntregada: { etiqueta: 'Entrega no realizada', Icono: Truck },
  PresupuestoPorVencer: { etiqueta: 'Presupuesto por vencer', Icono: CalendarClock },
  ChequePorVencer: { etiqueta: 'Cheque por vencer', Icono: Banknote },
  ChequeFechaDeCobro: { etiqueta: 'Llegó la fecha de cobro de un cheque', Icono: Banknote },
  ChequeSeVence: { etiqueta: 'Cheque a punto de vencerse', Icono: Banknote },
  VentaRechazadaAutorizacion: { etiqueta: 'Venta rechazada', Icono: ShieldX },
  VentaPendienteAutorizacion: { etiqueta: 'Venta pendiente de autorización', Icono: ShieldAlert },
  VentaAutorizada: { etiqueta: 'Venta autorizada', Icono: BadgeCheck },
  PagoProveedorPorVencer: { etiqueta: 'Pago a proveedor por vencer', Icono: Landmark },
  PagoProveedorVencido: { etiqueta: 'Pago a proveedor vencido', Icono: Landmark },
  VentaRegularizadaPorCobro: { etiqueta: 'Venta liberada al regularizarse la cuenta', Icono: BadgeCheck },
  VencimientoCalendario: { etiqueta: 'Vencimiento del calendario', Icono: CalendarClock },
  RecordatorioPersonal: { etiqueta: 'Recordatorio personal', Icono: AlarmClock },
  ResumenSemanal: { etiqueta: 'Resumen semanal de vencimientos', Icono: CalendarDays },
  ResumenMensual: { etiqueta: 'Resumen mensual de vencimientos', Icono: CalendarRange },
  EntregasPasadasAlProximoDia: { etiqueta: 'Entregas pasadas al próximo día', Icono: Truck },
  FiscalSuperaStockReal: { etiqueta: 'Stock fiscal por encima del real', Icono: FileWarning },
  TalonarioRemitoPorVencer: { etiqueta: 'CAI de remitos por vencer', Icono: Receipt },
  TalonarioRemitoPorAgotarse: { etiqueta: 'Talonario de remitos por agotarse', Icono: Receipt },
  RemitosSinFacturaAntesDelCierre: { etiqueta: 'Remitos por facturar antes del cierre', Icono: Receipt },
  RemitosEntregadosSinFactura: { etiqueta: 'Remitos entregados sin factura', Icono: Receipt },
  RemitosSinFacturaAlCierre: { etiqueta: 'Remitos sin facturar al cierre del mes', Icono: FileWarning },
  TransferenciaDelChofer: { etiqueta: 'Transferencia del chofer a confirmar', Icono: ArrowLeftRight },
  ViajeSinUbicacion: { etiqueta: 'Viaje sin ubicación', Icono: Truck },
}

export const GRUPOS_DE_AVISOS = ['Ventas', 'Cobros y pagos', 'Calendario', 'Facturación y stock', 'Clientes y cargas'] as const
export type GrupoDeAvisos = (typeof GRUPOS_DE_AVISOS)[number]

/**
 * En qué tema se muestra cada tipo en las preferencias. El servidor no lo manda: es una tabla del cliente
 * (lámina M18). `Record` exhaustivo: un tipo nuevo en el contrato sin grupo acá no compila.
 */
export const GRUPO_POR_TIPO: Record<TipoNotificacion, GrupoDeAvisos> = {
  VentaPendienteAutorizacion: 'Ventas',
  VentaAutorizada: 'Ventas',
  VentaRechazadaAutorizacion: 'Ventas',
  VentaNoEntregada: 'Ventas',
  VentaRegularizadaPorCobro: 'Ventas',
  PedidoEditadoPorDeposito: 'Ventas',
  PresupuestoPorVencer: 'Ventas',
  EntregasPasadasAlProximoDia: 'Ventas',
  ViajeSinUbicacion: 'Ventas',
  ChequePorVencer: 'Cobros y pagos',
  ChequeFechaDeCobro: 'Cobros y pagos',
  ChequeSeVence: 'Cobros y pagos',
  PagoProveedorPorVencer: 'Cobros y pagos',
  PagoProveedorVencido: 'Cobros y pagos',
  CajaSinCerrar: 'Cobros y pagos',
  TransferenciaDelChofer: 'Cobros y pagos',
  VencimientoCalendario: 'Calendario',
  RecordatorioPersonal: 'Calendario',
  ResumenSemanal: 'Calendario',
  ResumenMensual: 'Calendario',
  FiscalSuperaStockReal: 'Facturación y stock',
  TalonarioRemitoPorVencer: 'Facturación y stock',
  TalonarioRemitoPorAgotarse: 'Facturación y stock',
  RemitosSinFacturaAntesDelCierre: 'Facturación y stock',
  RemitosEntregadosSinFactura: 'Facturación y stock',
  RemitosSinFacturaAlCierre: 'Facturación y stock',
  SocioProvisorioPorVencer: 'Clientes y cargas',
  SocioDesactivadoAutomaticamente: 'Clientes y cargas',
  SolicitudCambioSocio: 'Clientes y cargas',
  SolicitudCambioResuelta: 'Clientes y cargas',
  ImportacionCompletada: 'Clientes y cargas',
}

/**
 * Color de cada área (maqueta "Origen, ícono y color"; el mismo mapa que `ESTILO_AREA` de la web). Sale de los tokens del tema,
 * así que cambia solo en oscuro. El color nunca va solo: el nombre del área se escribe al lado.
 */
export const COLOR_POR_GRUPO: Record<GrupoDeAvisos, (c: ForwardColors) => string> = {
  Ventas: (c) => c.action,
  'Cobros y pagos': (c) => c.chip.confirmado.text,
  Calendario: (c) => c.chip.enCurso.text,
  'Facturación y stock': (c) => c.chip.porAutorizar.text,
  'Clientes y cargas': (c) => c.textSecondary,
}

/** Color del área y fondo (mismo tono al 16 %) del cuadro del ícono. */
export function estiloDeGrupo(c: ForwardColors, grupo: GrupoDeAvisos | 'Otros' | null): { color: string; fondo: string } {
  if (!grupo || grupo === 'Otros') return { color: c.text, fondo: c.surfaceAlt }
  const color = COLOR_POR_GRUPO[grupo](c)
  return { color, fondo: `${color}29` }
}

/** Tema de un tipo; un tipo que esta versión no conoce va a "Otros". */
export function grupoDeTipo(tipo: string): GrupoDeAvisos | 'Otros' {
  return Object.prototype.hasOwnProperty.call(GRUPO_POR_TIPO, tipo) ? GRUPO_POR_TIPO[tipo as TipoNotificacion] : 'Otros'
}

/**
 * Facturación es solo de la web (S9): estos avisos no se muestran en mobile ni se ofrecen en las preferencias.
 * Se deriva de la tabla de temas, así un tipo fiscal nuevo en ese tema queda oculto sin tocar otra lista.
 */
export const esAvisoFiscal = (tipo: string): boolean => grupoDeTipo(tipo) === 'Facturación y stock'

/** Sin leer que mobile muestra: lo que dice el servidor menos los fiscales sin leer de esta página (los de más atrás no se conocen). */
export const fiscalesSinLeer = (pagina: { items: ReadonlyArray<{ tipo: string; leida: boolean }> }): number =>
  pagina.items.filter((a) => esAvisoFiscal(a.tipo) && !a.leida).length

export const SUSTANTIVO_AVISO = { uno: 'aviso', varios: 'avisos' }

/** Avisos sin leer de los otros depósitos. Un servidor anterior no manda el campo. */
export const avisosEnOtrosDepositos = (pagina?: { otrosDepositos?: components['schemas']['AvisosDeOtroDepositoDto'][] }) =>
  (pagina?.otrosDepositos ?? []).map(({ depositoId, depositoNombre, noLeidas }) => ({ depositoId, depositoNombre, cantidad: noLeidas }))

/**
 * La tabla única `AccionDestino → ruta de la app`. El servidor dice ADÓNDE en términos del
 * negocio y cada cliente decide cómo llegar. `null` = mobile no tiene esa pantalla (o es una
 * ficha sin id): el aviso se muestra sin botón, nunca con una navegación rota.
 */
export const RUTA_POR_DESTINO: Record<AccionDestino, (id: string | null) => string | null> = {
  Cheques: () => null, // Los cheques se operan en la web (bloque 12, D10).
  Venta: (id) => (id ? `/ventas/${encodeURIComponent(id)}` : null),
  VentasPendientesAutorizacion: () => '/autorizaciones',
  Caja: () => null, // La caja del día es de la web.
  Socios: () => '/socios',
  SolicitudesSocio: () => null, // Aprobar cambios de socios es de la web.
  Importaciones: () => null, // Las cargas masivas son de la web.
  Picking: () => '/logistica/picking',
  Compra: (id) => (id ? `/compras/${encodeURIComponent(id)}` : null),
  Calendario: () => '/calendario',
  Inventario: () => '/inventario',
  ConfiguracionFacturacion: () => null, // Talonarios y CAI se cargan desde la web.
  PosicionIva: () => null, // La posición de IVA es de la web.
  FotosDelDia: () => null, // La página de fotos del día (y la foto del aviso de transferencia) es solo de la web.
  // The console with that trip, as opened from the trip list: read-only for anyone but its driver.
  Viaje: (id) => (id ? `/logistica/consola?id=${encodeURIComponent(id)}` : null),
}

export function rutaDeAccion(accion: AccionSugerida | null | undefined): string | null {
  // hasOwn: un destino que esta versión no conoce no cae en un miembro del prototipo.
  if (!accion || !Object.prototype.hasOwnProperty.call(RUTA_POR_DESTINO, accion.destino)) return null
  return RUTA_POR_DESTINO[accion.destino](accion.entidadId ?? null)
}

/** Nombre e icono del aviso; `null` si esta versión no conoce el tipo (se muestra el título del servidor). */
export function avisoDeTipo(tipo: string): { etiqueta: string; Icono: LucideIcon } | null {
  return Object.prototype.hasOwnProperty.call(AVISO_POR_TIPO, tipo) ? AVISO_POR_TIPO[tipo as TipoNotificacion] : null
}
