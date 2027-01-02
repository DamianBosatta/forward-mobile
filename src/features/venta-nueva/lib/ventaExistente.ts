import { esError } from '@/core/api/errores'
import type { VentaActionResponseDto } from '@/libs/api-client/types'

/**
 * El servidor devolvió la venta que ya existía con esa clave (CreateVentaCommandHandler, operación repetida). Manda su marca; el
 * texto es para el servidor que todavía no la manda.
 */
export const yaExistia = (r: VentaActionResponseDto) => r.repetida === true || /ya hab[ií]a sido creada/i.test(r.message ?? '')

/**
 * Los 409 del alta que dicen que ya hay una venta y la traen en `data`. `ClaveIdempotenciaConOtroCuerpo`: la clave ya grabó otro
 * pedido (forward-system #867). `BorradorYaConvertido`: otro intento, con otra clave, ya convirtió ese borrador. Sin la venta: null.
 */
export function ventaDelConflicto(e: unknown, codigo: 'ClaveIdempotenciaConOtroCuerpo' | 'BorradorYaConvertido'): VentaActionResponseDto | null {
  if (!esError(e, codigo)) return null
  const v = e.data as Partial<VentaActionResponseDto> | undefined
  return typeof v?.ventaId === 'string' && v.ventaId ? (v as VentaActionResponseDto) : null
}
