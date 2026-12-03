
/**
 * Cómo se nombra a un cliente en mobile (regla del dueño): el cliente se identifica por la
 * DIRECCIÓN de entrega, que va como título; el nombre (contacto y local) va en una línea aparte,
 * nunca pegado al string de la dirección. Por eso no se usa `displayName` del servidor, que los une.
 */
export interface ClienteNombrable {
  direccion?: string | null
  nombreFantasia?: string | null
  nombreContacto?: string | null
  razonSocial?: string | null
}

export const SIN_DIRECCION = 'Sin dirección cargada'

export function direccionDeEntrega(c: ClienteNombrable): string {
  return c.direccion?.trim() || SIN_DIRECCION
}

/** "Contacto · Local": el local es el nombre de fantasía o, si no hay, la razón social. */
export function nombreDelCliente(c: ClienteNombrable): string {
  const local = c.nombreFantasia?.trim() || c.razonSocial?.trim() || ''
  const contacto = c.nombreContacto?.trim() || ''
  return [contacto, local].filter((p, i, todos) => p && todos.indexOf(p) === i).join(' · ')
}

/** Dos letras para el avatar, de la dirección (una sola regla: `iniciales` de core/utils/texto). */
export { iniciales as inicialesDeDireccion } from '@/core/utils/texto'

export type TipoCondicionPago = 'Contado' | 'DiasDesdeEntrega' | 'DiasDesdeFactura' | 'DiaFijoDelMes'
export const CONDICIONES_IVA = ['Responsable Inscripto', 'Monotributista', 'Exento', 'Consumidor Final']

export const TIPOS_PAGO: { value: TipoCondicionPago; label: string }[] = [
  { value: 'Contado', label: 'Contado' },
  { value: 'DiasDesdeEntrega', label: 'Días desde la entrega' },
  { value: 'DiasDesdeFactura', label: 'Días desde la factura' },
  { value: 'DiaFijoDelMes', label: 'Día fijo del mes' },
]

export interface CondicionPago {
  tipo?: TipoCondicionPago
  dias?: number | null
  diaDelMes?: number | null
  descripcion?: string | null
}

/** Texto de la condición de pago. Sin condición cargada el servidor trata al cliente como contado. */
export function textoCondicionPago(cp?: CondicionPago | null): string {
  if (cp?.descripcion?.trim()) return cp.descripcion.trim()
  switch (cp?.tipo) {
    case 'DiasDesdeEntrega': return `Cuenta corriente, ${cp.dias ?? '—'} días desde la entrega`
    case 'DiasDesdeFactura': return `Cuenta corriente, ${cp.dias ?? '—'} días desde la factura`
    case 'DiaFijoDelMes': return `Cuenta corriente, el día ${cp.diaDelMes ?? '—'} de cada mes`
    default: return 'Contado'
  }
}

/** "N de M clientes" (lámina clientes-lista), con singular: "1 de 1 cliente". Un solo contador para Clientes, Cuentas y Proveedores (pasan su sustantivo). El saldo de toda la cartera va aparte. */
export function textoCantidad(cantidad: number, total: number, uno = 'cliente', varios = 'clientes'): string {
  return `${cantidad} de ${total} ${total === 1 ? uno : varios}`
}

/** La condición que viaja al servidor, a partir del tipo elegido y el plazo tipeado (días o día del mes). */
export function condicionPagoParaEnviar(tipo: TipoCondicionPago, plazo: string) {
  const n = plazo.trim() === '' ? null : Number(plazo)
  if (tipo === 'DiaFijoDelMes') return { tipo, diaDelMes: n }
  if (tipo === 'Contado') return { tipo }
  return { tipo, dias: n }
}
