import type { CondicionPago } from '@/core/utils/cliente'
import { saldoEnPalabras } from '@/features/socios/lib/saldo'

/**
 * Cómo se le paga al proveedor, en pocas palabras ("30 días de factura"). Null si el servidor no
 * trae condición: a un proveedor sin condición no se le asume contado, se avisa que faltan datos.
 */
export function condicionBreve(cp?: CondicionPago | null): string | null {
  switch (cp?.tipo) {
    case 'Contado': return 'Contado'
    case 'DiasDesdeFactura': return `${cp.dias ?? '—'} días de factura`
    case 'DiasDesdeEntrega': return `${cp.dias ?? '—'} días de entrega`
    case 'DiaFijoDelMes': return `el día ${cp.diaDelMes ?? '—'} de cada mes`
    default: return null
  }
}

const ETIQUETA_ANTERIOR = { 'Le debo': 'Le debemos', 'Me debe': 'A favor', 'Al día': 'Al día' } as const

/** Los textos que todavía muestran la fila y la ficha de proveedor; se va cuando usen la palabra de `saldoEnPalabras`. */
export function etiquetaDeSaldoDelProveedor(saldo: number): { etiqueta: 'Le debemos' | 'A favor' | 'Al día'; monto: number } {
  const { palabra, monto } = saldoEnPalabras(saldo, 'proveedor')
  return { etiqueta: ETIQUETA_ANTERIOR[palabra], monto }
}

/** Una sola frase para "al proveedor le falta algo para comprarle": chip, avisos y filas la comparten (MC-14). */
export const FALTAN_DATOS_DE_COMPRA = 'Faltan datos de compra'
export const AVISO_FALTAN_DATOS = `${FALTAN_DATOS_DE_COMPRA}: la condición de pago tiene que estar cargada.`
export const AVISO_CAMPOS_SENSIBLES_PROVEEDOR = 'La razón social y el CUIT los cambia un administrador: pedilo con «Pedir cambio» en la ficha del proveedor.'
export const AVISO_EDICION_PROVEEDOR = 'No se dan de baja desde la app.'
export const RAZON_SOCIAL_CORTA = 'La razón social necesita al menos 3 caracteres.'
export const CUIT_INVALIDO = 'El CUIT no es válido: revisá los números.'
export const PLAZO_FALTANTE = 'Indicá los días de la condición de pago.'
export const DIA_DEL_MES_FALTANTE = 'Indicá el día del mes de la condición de pago.'

/** Pie de la lista: cuántos proveedores se cargaron de cuántos hay. */
export function textoCantidadProveedores(cantidad: number, total: number): string {
  return `${cantidad} de ${total} proveedores`
}

export interface TramoDeEntrega { dias: string; horario: string }

/**
 * Horarios de entrega del proveedor por tramo (lámina proveedores-ficha, D10). Hoy el servidor no los manda
 * (no se sabe si el campo `horario` del socio cubre varios tramos): la ficha dice "A confirmar".
 * TODO API: leerlos del socio cuando el endpoint los traiga por tramo y devolver `confirmados: true`.
 */
export function horariosDeEntrega(_proveedor: unknown): { tramos: TramoDeEntrega[]; confirmados: boolean } {
  return { tramos: [], confirmados: false }
}

/** Lo que un proveedor recién guardado todavía no tiene para poder comprarle (misma regla que `SocioComercial.CondicionesDeCompraFaltantes`). */
export function condicionesDeCompraFaltantesDeAlta(enviado: { condicionPago?: unknown; franjaEntrega?: readonly unknown[] | null }): string[] {
  const faltan: string[] = []
  if (!enviado.condicionPago) faltan.push('condición de pago')
  if (!enviado.franjaEntrega || enviado.franjaEntrega.length === 0) faltan.push('franja de entrega')
  return faltan
}

/** Mismo texto que la web: "Falta cargar la condición de pago y franja de entrega: hasta entonces no se le pueden hacer compras." */
export function avisoFaltanCondicionesDeCompra(faltan: readonly string[]): string {
  return `Falta cargar la ${faltan.join(' y ')}: hasta entonces no se le pueden hacer compras.`
}
