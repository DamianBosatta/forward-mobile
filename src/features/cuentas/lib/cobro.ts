import type { RegistrarPagoMultilineaCommand } from '@/libs/api-client/types'
import { formatImporte } from '@/core/ui/fw/formatImporte'
import { leerNumero } from '@/core/utils/numero'
import { mensajeDeEscala, sumarMontos } from '@/libs/reglas/dinero'
import type { MonedaPermitida } from '@/libs/reglas/monedas'
import type { Contraparte } from './contraparte'

/** "7/10/2026" o "07/10/2026" → "2026-10-07" (día argentino, como lo interpreta el servidor). */
export function leerFecha(texto: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto.trim())
  if (!m) return null
  const [dia, mes, anio] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(Date.UTC(anio, mes - 1, dia))
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

/** "2026-10-07" → "07/10/2026", para precargar el campo. */
export function mostrarFecha(iso: string): string {
  const [anio, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${anio}`
}

export interface FormCobro {
  monto: string
  medioPagoId: string | null
  esCheque: boolean
  /** El medio elegido entra a una caja de efectivo: el servidor necesita saber de qué depósito. */
  requiereCaja: boolean
  /** Medio de tarjeta en un cobro (`entraAlAcreditarse`): no lleva cuenta propia, la cuenta se elige al acreditar. */
  entraAlAcreditarse?: boolean
  depositoId: string | null
  referencia: string
  cheque: { numero: string; banco: string; titular: string; emision: string; pago: string }
  /** Cuenta propia donde entró la transferencia o el depósito; null = la del medio (la decide el servidor). */
  cuentaPropiaId: string | null
  /** URL del comprobante ya subido (`POST /Media/upload-comprobante`). */
  comprobanteUrl: string | null
  /** URL de la foto del cheque ya subida (`POST /Media/upload-cheque`). */
  chequeFotoUrl: string | null
  /** Imputación manual: id del comprobante → monto tipeado, en el orden en que se eligieron. Null = automática. */
  imputaciones: Record<string, string> | null
  /**
   * Cobro combinado (lámina ResCobro, "Podés combinar"): los medios que se suman al primero, cada uno con su
   * monto. Vacío = cobro de un medio. Sin cheque (el servidor no acepta cheques en un cobro de varias líneas).
   * Cada uno lleva su cuenta propia y su comprobante, como el primero (pedido #8 de la planilla del 20-12).
   */
  otrosMedios: OtroMedio[]
}

export interface OtroMedio {
  medioPagoId: string | null
  monto: string
  esCheque: boolean
  requiereCaja: boolean
  /** Ver `FormCobro.entraAlAcreditarse`. */
  entraAlAcreditarse?: boolean
  /** Cuenta propia donde entró esta línea; null = la del medio (la decide el servidor). Un borrador viejo no la trae. */
  cuentaPropiaId?: string | null
  /** URL del comprobante de esta línea (`PagoLineaInput.comprobanteUrl`). Un borrador viejo no la trae. */
  comprobanteUrl?: string | null
}

export interface ChequeRecibido {
  numero: string
  banco: string
  titular: string
  fechaEmision: string
  fechaPago: string
  monto: number
  imagenUrl?: string
}

export interface ImputacionCobro {
  documentoId: string
  monto: number
}

interface LineaCobro {
  medioPagoId: string
  monto: number
  cuentaPropiaId?: string
  /** Foto del comprobante de esta línea; la de la primera viaja en el `comprobanteUrl` del cobro, como siempre. */
  comprobanteUrl?: string
  chequesRecibidos?: ChequeRecibido[]
  /** Pago a un proveedor con un cheque propio nuevo (el endoso de la cartera no va en el teléfono, D10). */
  chequesPropiosEntregados?: ChequeRecibido[]
}

/**
 * Cuerpo de `POST /Finanzas/pagos/multilinea`: una línea por medio (una sola, salvo el cobro combinado). No lleva `tipoCuenta`: sin
 * `imputaciones`, el servidor elige la cuenta de la deuda más vieja e imputa solo (FIFO); con ellas,
 * usa la cuenta de los comprobantes elegidos.
 */
export interface CobroPayload {
  socioComercialId: string
  referencia?: string
  /** Depósito de la caja que recibe el efectivo; con 2+ cajas abiertas el servidor no lo adivina (#699). */
  depositoId?: string
  /**
   * Clave de idempotencia del cobro (forward-system, `RegistrarPagoMultilineaCommand.claveIdempotencia`): una
   * por cobro, la misma en cada reintento. Un servidor anterior la ignora.
   */
  claveIdempotencia?: RegistrarPagoMultilineaCommand['claveIdempotencia']
  comprobanteUrl?: string
  imputaciones?: ImputacionCobro[]
  /** Siempre pesos en el cobro y en el pago a un proveedor: ver {@link MONEDA_DEL_COBRO}. */
  moneda?: MonedaPermitida
  lineas: LineaCobro[]
}

/**
 * El cobro de varias líneas y el pago a un proveedor (comparten cuerpo) van siempre en pesos, sin selector de moneda (decisión del dueño, MF-06: "No, solo pesos").
 * El servidor ya asume ARS sin moneda; mandarla explícita no cambia su huella de idempotencia.
 */
export const MONEDA_DEL_COBRO: MonedaPermitida = 'ARS'

export const SIN_COMPROBANTES = 'Elegí al menos un comprobante o volvé a la imputación automática.'
export const MONTO_IMPUTADO_INVALIDO = 'Revisá el monto a imputar de cada comprobante.'
export const IMPUTADO_DE_MAS = 'Lo imputado no puede superar el monto.'
/** Mismos textos que la web (`validar-registro-pago.ts`, validarLineasMultilinea). */
export const LINEA_INCOMPLETA = 'Hay líneas incompletas: completá el medio y el monto, o quitalas.'
export const CHEQUE_SOLO_EN_UN_MEDIO = 'El cheque se carga en un cobro de un solo medio: sacá esa línea o usá el cobro simple.'

/** Alguna línea del cobro (la primera o las otras) entra a una caja de efectivo. */
export const entraACaja = (f: Pick<FormCobro, 'requiereCaja' | 'otrosMedios'>) => f.requiereCaja || f.otrosMedios.some(o => o.requiereCaja)

/** Las otras líneas del cobro combinado, validadas; el cheque no se combina (A-1114 en el servidor). */
/** La misma escala que guarda la base (numeric(18,2), X10): el servidor rechazaría 10,555. */
function escalaDeAlguno(montos: number[], nombre: string): string | null {
  for (const m of montos) {
    const escala = mensajeDeEscala(m, nombre)
    if (escala) return `${escala}.`
  }
  return null
}

type DestinoDeLinea = Pick<OtroMedio, 'cuentaPropiaId' | 'requiereCaja' | 'esCheque' | 'entraAlAcreditarse'>
/** Cuenta y comprobante van con un medio que no entra a caja ni es cheque: lo que muestra `DestinoDelCobro`. */
const llevaComprobante = (l: Omit<DestinoDeLinea, 'cuentaPropiaId'>) => !l.requiereCaja && !l.esCheque
/**
 * La cuenta propia solo vale para un medio que no entra a caja ni es cheque (el servidor la ignora en los demás), ni
 * para la tarjeta que entra al acreditarse: el servidor la rechaza (`CuentaPropiaEnLineaDeTarjeta`, E0-4).
 */
const vaACuentaPropia = (l: DestinoDeLinea) => !!l.cuentaPropiaId && llevaComprobante(l) && !l.entraAlAcreditarse

function armarOtrosMedios(f: FormCobro): { lineas: LineaCobro[] } | { error: string } {
  if (f.otrosMedios.length === 0) return { lineas: [] }
  const lineas = f.otrosMedios.map(o => ({ medioPagoId: o.medioPagoId, monto: leerNumero(o.monto) }))
  if (lineas.some(l => !l.medioPagoId || l.monto === null || l.monto <= 0)) return { error: LINEA_INCOMPLETA }
  const escala = escalaDeAlguno(lineas.map(l => l.monto!), 'Cada monto')
  if (escala) return { error: escala }
  if (f.esCheque || f.otrosMedios.some(o => o.esCheque)) return { error: CHEQUE_SOLO_EN_UN_MEDIO }
  return {
    lineas: f.otrosMedios.map((o, i) => ({
      medioPagoId: lineas[i].medioPagoId!,
      monto: lineas[i].monto!,
      ...(vaACuentaPropia(o) ? { cuentaPropiaId: o.cuentaPropiaId! } : {}),
      ...(llevaComprobante(o) && o.comprobanteUrl ? { comprobanteUrl: o.comprobanteUrl } : {}),
    })),
  }
}

/** Las imputaciones manuales elegidas; `undefined` con la automática. Cuánto se puede imputar a cada uno lo valida el servidor. */
function armarImputaciones(elegidas: FormCobro['imputaciones'], total: number): { imputaciones?: ImputacionCobro[] } | { error: string } {
  if (!elegidas) return {}
  const items = Object.entries(elegidas).map(([documentoId, texto]) => ({ documentoId, monto: leerNumero(texto) }))
  if (items.length === 0) return { error: SIN_COMPROBANTES }
  const imputaciones = items.flatMap(i => (i.monto !== null && i.monto > 0 ? [{ documentoId: i.documentoId, monto: i.monto }] : []))
  if (imputaciones.length !== items.length) return { error: MONTO_IMPUTADO_INVALIDO }
  if (sumarMontos(imputaciones.map(i => i.monto)) > total) return { error: IMPUTADO_DE_MAS }
  const escala = escalaDeAlguno(imputaciones.map(i => i.monto), 'Cada monto imputado')
  if (escala) return { error: escala }
  return { imputaciones }
}

function armarCheque(f: FormCobro, monto: number): { cheque: ChequeRecibido } | { error: string } {
  const { numero, banco, titular } = f.cheque
  if (!numero.trim() || !banco.trim() || !titular.trim()) return { error: 'Completá número, banco y titular del cheque.' }
  const fechaEmision = leerFecha(f.cheque.emision)
  const fechaPago = leerFecha(f.cheque.pago)
  if (!fechaEmision || !fechaPago) return { error: 'Las fechas del cheque van como dd/mm/aaaa.' }
  const foto = f.chequeFotoUrl ? { imagenUrl: f.chequeFotoUrl } : {}
  return { cheque: { numero: numero.trim(), banco: banco.trim(), titular: titular.trim(), fechaEmision, fechaPago, monto, ...foto } }
}


/**
 * Lo mínimo para no mandar algo que el servidor va a rechazar seguro; el resto lo valida él. Con
 * `claveIdempotencia`, el cuerpo la lleva: la misma clave en cada reintento del mismo cobro.
 * `contraparte`: a un proveedor el cheque es propio y se entrega (`chequesPropiosEntregados`); a un cliente,
 * de tercero y se recibe (`chequesRecibidos`). El resto del cuerpo es el mismo: el servidor deduce el sentido.
 */
export function armarCobro(
  socioId: string,
  f: FormCobro,
  claveIdempotencia?: string,
  contraparte: Contraparte = 'cliente',
): { payload: CobroPayload } | { error: string } {
  const monto = leerNumero(f.monto)
  if (monto === null || monto <= 0) return { error: 'Ingresá el monto.' }
  const escala = escalaDeAlguno([monto], 'El monto')
  if (escala) return { error: escala }
  if (!f.medioPagoId) return { error: 'Elegí el medio de pago.' }
  const otros = armarOtrosMedios(f)
  if ('error' in otros) return otros
  const total = sumarMontos([monto, ...otros.lineas.map(l => l.monto)])
  const imputacion = armarImputaciones(f.imputaciones, total)
  if ('error' in imputacion) return imputacion
  const cheque = f.esCheque ? armarCheque(f, monto) : null
  if (cheque && 'error' in cheque) return cheque

  const linea: LineaCobro = {
    medioPagoId: f.medioPagoId,
    monto,
    ...(vaACuentaPropia(f) ? { cuentaPropiaId: f.cuentaPropiaId! } : {}),
    ...(cheque ? (contraparte === 'proveedor' ? { chequesPropiosEntregados: [cheque.cheque] } : { chequesRecibidos: [cheque.cheque] }) : {}),
  }
  return {
    payload: {
      socioComercialId: socioId,
      referencia: f.referencia.trim() || undefined,
      ...(entraACaja(f) && f.depositoId ? { depositoId: f.depositoId } : {}),
      ...(claveIdempotencia ? { claveIdempotencia } : {}),
      ...(f.comprobanteUrl ? { comprobanteUrl: f.comprobanteUrl } : {}),
      ...imputacion,
      moneda: MONEDA_DEL_COBRO,
      lineas: [linea, ...otros.lineas],
    },
  }
}

export const NO_ES_FISCAL = 'Constancia de cobro, no es un comprobante fiscal.'

export interface LineaDeRecibo { medio: string; monto: number }

/** Texto plano del recibo que se manda por el menú de compartir; no es un comprobante fiscal. */
export function textoDeRecibo(r: { cliente: string; fecha: string; total: number; lineas: LineaDeRecibo[]; cuenta?: string | null }): string {
  const medios = r.lineas.map(l => `${l.medio} ${formatImporte(l.monto)}`).join(' + ')
  return [
    `Recibo de cobro - ${r.cliente}`,
    `Fecha: ${r.fecha}`,
    `Total: ${formatImporte(r.total)}`,
    medios ? `Medios: ${medios}` : null,
    r.cuenta ? `Cuenta: ${r.cuenta}` : null,
    NO_ES_FISCAL,
  ].filter(Boolean).join('\n')
}
