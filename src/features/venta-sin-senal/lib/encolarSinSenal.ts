import { esSinRespuesta } from '@/core/api/errores'
import { encolarVenta, type DatosParaEncolar, type VentaEnCola } from './cola'

/**
 * El alta de la venta falló: si quedó sin respuesta (no llegó, se cortó por plazo o la API estaba caída, y pudo grabarse) la venta
 * queda en el teléfono (V9) con la clave de su alta y el total que vio el vendedor, y se manda sola cuando vuelva la
 * señal con esa misma clave. Un error que contesta la API (400, 500) NO se encola: lo tiene que ver el vendedor en la venta.
 * Devuelve la venta encolada, o null si no corresponde (el llamador sigue con el error de siempre).
 * La misma clave dos veces queda una sola vez: volver a tocar Confirmar no duplica nada.
 */
export function encolarSiFaltaSenal(usuarioId: string | undefined, error: unknown, d: Omit<DatosParaEncolar, 'yaSeIntento'>): VentaEnCola | null {
  // Una venta directa descuenta stock y queda entregada en el acto: sin señal NO se guarda para después.
  if (!usuarioId || !esSinRespuesta(error) || d.alta.entregaInmediata) return null
  return encolarVenta(usuarioId, { ...d, yaSeIntento: true })
}
