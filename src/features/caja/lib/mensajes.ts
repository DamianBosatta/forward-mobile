import { ApiError } from '@/core/api/client'
import { mensajeDeError } from '@/core/api/errores'

export type PasoDeTransferencia = 'enviar' | 'recibir' | 'rechazar' | 'cancelar'

/** El 409 `CajaCerrada` dice cuál caja falta según el paso: la del origen al enviar o devolver, la del destino al recibir. */
const SIN_CAJA: Record<PasoDeTransferencia, string> = {
  enviar: 'La caja de tu depósito tiene que estar abierta para enviar efectivo. No se movió plata.',
  recibir: 'La caja de tu depósito tiene que estar abierta para recibir el efectivo. Sigue en tránsito.',
  rechazar: 'La caja del depósito de origen tiene que estar abierta para devolver la plata. El efectivo sigue en tránsito.',
  cancelar: 'La caja del depósito de origen tiene que estar abierta para devolver la plata. El efectivo sigue en tránsito.',
}

/** Lo que ve quien falló: con la caja cerrada (409 `CajaCerrada`) qué hacer; el resto, el mensaje del servidor (X4). */
export function mensajeDeTransferencia(e: unknown, paso: PasoDeTransferencia): string {
  if (e instanceof ApiError && e.codigo === 'CajaCerrada') return SIN_CAJA[paso]
  return mensajeDeError(e, 'No se pudo completar la operación.')
}

/** Las dos cuentas de efectivo de un depósito, con el nombre que ve quien elige de cuál sale la plata (igual que la web). */
export const CUENTAS_DE_EFECTIVO: readonly { valor: 'Normal' | 'Tst'; etiqueta: string }[] = [
  { valor: 'Normal', etiqueta: 'Efectivo (con factura)' },
  { valor: 'Tst', etiqueta: 'Efectivo sin factura' },
]

export function etiquetaDeCuenta(cuenta: string | undefined): string {
  return CUENTAS_DE_EFECTIVO.find((c) => c.valor === cuenta)?.etiqueta ?? 'Efectivo'
}

const VERBO_DEL_PASO: Record<string, string> = { Recibida: 'Recibió', Cancelada: 'Canceló', Rechazada: 'Rechazó' }
export const verboDelPaso = (estado: string) => VERBO_DEL_PASO[estado] ?? estado
