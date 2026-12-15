import { mostrarNumero } from '@/core/utils/numero'

/**
 * El stock como lo lee quien compra: bultos primero y las unidades sueltas después ("12 bultos + 4 u.", "9 bultos",
 * "4 u." si no llega a un bulto). Sin bulto (1 o sin dato) todo va en unidades. Es la contracara de `stockDeTarjeta`
 * de la venta, que prioriza la unidad.
 */
export function stockEnBultos(unidades: number, unidadesPorBulto: number | null | undefined): string {
  const n = Math.max(0, unidades)
  const porBulto = unidadesPorBulto != null && unidadesPorBulto > 1 ? unidadesPorBulto : 1
  if (porBulto === 1) return `${mostrarNumero(n)} u.`
  const bultos = Math.floor(n / porBulto)
  const sueltas = Math.round((n - bultos * porBulto) * 1000) / 1000
  const textoBultos = `${mostrarNumero(bultos)} ${bultos === 1 ? 'bulto' : 'bultos'}`
  if (bultos === 0) return `${mostrarNumero(sueltas)} u.`
  return sueltas > 0 ? `${textoBultos} + ${mostrarNumero(sueltas)} u.` : textoBultos
}
