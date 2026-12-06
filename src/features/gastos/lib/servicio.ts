import type { components } from '@/libs/api-client/generated/schema'
import { leerNumero } from '@/features/venta-nueva/lib/linea'
import { mensajeDeEscala } from '@/libs/reglas/dinero'

/** Sin la clave: `conClave` la agrega por intento. */
export type GastoPayload = Omit<components['schemas']['RegistrarGastoCommand'], 'claveIdempotencia'>

export interface FormServicio {
  monto: string
  tipoGastoId: string | null
  descripcion: string
  medioPagoId: string | null
  cuentaOrigenId: string | null
  comprobanteUrl: string | null
}

/** Qué falta para registrar el pago (misma regla que el servidor: monto > 0 con hasta 2 decimales, concepto, medio y cuenta de origen; la caja es solo web). */
export function validarServicio(f: FormServicio): string | null {
  const n = leerNumero(f.monto)
  if (n === null || n <= 0) return 'Ingresá el monto.'
  // La misma escala que guarda la base (numeric(18,2), X10): el servidor rechazaría 10,555.
  const escala = mensajeDeEscala(n, 'El monto')
  if (escala) return `${escala}.`
  if (!f.tipoGastoId) return 'Elegí el concepto.'
  if (!f.medioPagoId) return 'Elegí cómo se pagó.'
  if (!f.cuentaOrigenId) return 'Elegí la cuenta de origen.'
  return null
}

/** Cuerpo de `POST /gastos`. El servidor exige descripción: sin una escrita va el nombre del concepto. */
export function cuerpoDelGasto(f: FormServicio, nombreConcepto: string): GastoPayload {
  return {
    descripcion: f.descripcion.trim() || nombreConcepto,
    monto: leerNumero(f.monto) ?? 0,
    tipoGastoId: f.tipoGastoId ?? undefined,
    medioPagoId: f.medioPagoId ?? undefined,
    cuentaOrigenId: f.cuentaOrigenId,
    comprobanteUrl: f.comprobanteUrl,
  }
}
