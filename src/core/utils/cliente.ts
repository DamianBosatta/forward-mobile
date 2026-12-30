import { formatImporte } from '@/core/ui/fw/formatImporte'
import { normalizarBusqueda } from './texto'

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

/** «Calle, Localidad» en un renglón. Si la dirección ya nombra la localidad (así la devuelve el mapa), no se repite. */
export function direccionConLocalidad(direccion?: string | null, localidad?: string | null): string {
  const calle = direccion?.trim() ?? ''
  const lugar = localidad?.trim() ?? ''
  const yaLaNombra = calle.split(',').some(parte => normalizarBusqueda(parte.trim()) === normalizarBusqueda(lugar))
  return [calle, yaLaNombra ? '' : lugar].filter(Boolean).join(', ')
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

/** "Mostrando N de M", con " · Saldo $ X" solo si el servidor dio el saldo de toda la cartera. */
export function textoMostrando(cantidad: number, total: number, saldoTotal?: number): string {
  const saldo = saldoTotal !== undefined ? ` · Saldo ${formatImporte(saldoTotal, { centavos: false })}` : ''
  return `Mostrando ${cantidad} de ${total}${saldo}`
}

/** La condición que viaja al servidor, a partir del tipo elegido y el plazo tipeado (días o día del mes). */
export function condicionPagoParaEnviar(tipo: TipoCondicionPago, plazo: string) {
  const n = plazo.trim() === '' ? null : Number(plazo)
  if (tipo === 'DiaFijoDelMes') return { tipo, diaDelMes: n }
  if (tipo === 'Contado') return { tipo }
  return { tipo, dias: n }
}
