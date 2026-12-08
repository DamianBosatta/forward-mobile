import { borrarBorrador, guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import type { Contraparte } from '../lib/contraparte'
import type { FormCobro } from '../lib/cobro'
import type { PasoCobro } from '../components/PasosCobro'

export type Objetivo = 'vencido' | 'saldo'

/** Lo que se guarda de un cobro o un pago a medio cargar: el formulario, la guía y en qué paso iba. */
export interface BorradorDeCobro { f: FormCobro; objetivo: Objetivo | null; paso: PasoCobro }

const prefijo = (c: Contraparte) => (c === 'proveedor' ? 'pago' : 'cobro')
/** Un borrador por cliente (o proveedor): cada uno es otra operación, con su propia clave de idempotencia. */
export const claveDelCobro = (c: Contraparte, socioId: string) => `${prefijo(c)}:${socioId}`
const claveDelUltimo = (c: Contraparte) => `${prefijo(c)}:ultimo`

export const rutaDelCobro = (c: Contraparte) => (c === 'proveedor' ? '/(tabs)/tesoreria/pagos/pagar' : '/(tabs)/cuentas/cobro')

/** Hay algo cargado que se pierde al irse (no cuenta la fecha del cheque, que arranca en hoy). */
export const hayDatosEnCobro = (f: FormCobro, objetivo: Objetivo | null) =>
  !!f.monto || !!f.medioPagoId || f.otrosMedios.length > 0 || !!f.referencia || f.imputaciones !== null || objetivo !== null

/** Abrir sin cliente elegido: el último cobro (o pago) que quedó a medias y todavía no venció, para retomarlo en su paso. */
export function ultimoCobroGuardado(c: Contraparte): { socioId: string; paso: PasoCobro } | null {
  const u = leerBorrador<{ socioId: string }>(claveDelUltimo(c))?.valor
  const b = u ? leerBorrador<BorradorDeCobro>(claveDelCobro(c, u.socioId))?.valor : null
  return u && b ? { socioId: u.socioId, paso: b.paso } : null
}

export const pasoGuardadoDelCobro = (c: Contraparte, socioId: string): PasoCobro | null =>
  leerBorrador<BorradorDeCobro>(claveDelCobro(c, socioId))?.valor.paso ?? null

export const recordarUltimoCobro = (c: Contraparte, socioId: string) => guardarBorrador(claveDelUltimo(c), { socioId })
export const olvidarUltimoCobro = (c: Contraparte) => borrarBorrador(claveDelUltimo(c))
