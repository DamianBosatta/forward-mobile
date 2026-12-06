import type { CatalogoStockItem } from '@/libs/api-client'
import { derivarFloorBroken, esPrecioValido } from '@/features/ventas/lib/descuentos'
import { aDecimal, aNumero, dividirPorCien, multiplicarDecimales, restarDecimales } from '@/libs/reglas/dinero'

/**
 * Avisos de "Editar línea" (plan 9 §2.1). Son avisos, no decisiones: comparan con los
 * datos que ya mandó el servidor (tope del perfil, precio mínimo, costo directo) y el
 * servidor vuelve a evaluar todo al guardar. La matemática del descuento y del piso es
 * la de ventas/lib/descuentos.ts; acá solo se elige qué aviso mostrar.
 */

/** Mismo texto que VendedorDiscountCapPolicy.cs y la web para quien no tiene tope configurado. */
export const MENSAJE_TOPE_SIN_CONFIGURAR =
  'No tenés un límite de descuento configurado. Comunicate con el administrador para poder aplicar descuentos.'

export type AvisoTope = 'porAutorizar' | 'sinConfigurar' | null

/**
 * Tope del vendedor (`maxDescuentoPorcentaje` del perfil). Con tope > 0, pasarse va a
 * autorización. Con 0 (sin perfil o tope en 0) cualquier descuento rebota, salvo que tenga
 * CAP_EXENTO_TOPE_DESCUENTO (mismo corte que resolverEstadoTopeDescuentoVendedor de la web).
 */
export function avisoTope(pct: number, tope: number, exento: boolean): AvisoTope {
  if (tope > 0) return pct > tope ? 'porAutorizar' : null
  return pct > 0 && !exento ? 'sinConfigurar' : null
}

export type AvisoPiso = 'rojo' | 'amarillo' | null

/**
 * `base × (1 − pct / 100)` exacto y SIN redondear (libs/reglas/dinero, X10): el servidor compara así el precio efectivo
 * contra el costo directo (ItemFloorEvaluation: "compared UNROUNDED"). En coma flotante, 0,70 con 5 % da 0,66499… y
 * quedaba debajo de un costo de 0,665.
 */
function precioConDescuentoSinRedondear(base: number, pct: number): number {
  if (!Number.isFinite(base) || !Number.isFinite(pct)) return Number.NaN
  return aNumero(dividirPorCien(multiplicarDecimales(aDecimal(base), restarDecimales(aDecimal(100), aDecimal(pct)))))
}

/**
 * Piso de la línea con el descuento por ítem. Rojo: debajo del costo directo (el servidor
 * la rechaza; el dato solo llega con CAP_VER_COSTOS). Amarillo: debajo del precio mínimo
 * rentable (va a autorización). Piso desconocido: sin aviso (fail-open, REQ-BANDS-03).
 */
export function avisoPiso(
  producto: Pick<CatalogoStockItem, 'precioMinimoRentable' | 'costoDirecto'>,
  precioBase: number,
  pct: number,
): AvisoPiso {
  const efectivo = precioConDescuentoSinRedondear(precioBase, pct)
  if (producto.costoDirecto != null && !esPrecioValido(efectivo, producto.costoDirecto)) return 'rojo'
  const roto = derivarFloorBroken({ descItemPct: pct, descGeneralPct: 0, precioVenta: precioBase, precioMinimo: producto.precioMinimoRentable })
  return roto ? 'amarillo' : null
}

// El parser es-AR vive en src/core/utils/numero (lo usan la venta y la compra).
// leerNumero: re-export solo para CantidadOfertaPantalla, hasta que entre M-3; todo lo demás lo importa de @/core/utils/numero.
export { leerNumero, mostrarNumero } from '@/core/utils/numero'
