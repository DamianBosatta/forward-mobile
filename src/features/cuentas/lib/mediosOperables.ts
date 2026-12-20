import type { CuentaParaCobrar, MedioDePago } from '../api/cobros'
import type { Contraparte } from './contraparte'

type MedioConCondiciones = Pick<MedioDePago, 'id' | 'requiereCaja' | 'esCheque' | 'cuentaPropiaDefaultId' | 'comisionPorcentaje' | 'diasAcreditacion'>

/**
 * Un cobro con un medio de tarjeta (comisión o días de acreditación, no cheque) no entra a ninguna cuenta propia
 * al cobrarlo: entra el bruto recién al acreditarse. Misma regla que `entraAlAcreditarse` de la web (E0-4, B-202).
 */
export const entraAlAcreditarse = (m: Pick<MedioDePago, 'esCheque' | 'comisionPorcentaje' | 'diasAcreditacion'> | undefined, contraparte: Contraparte) =>
  contraparte === 'cliente' && !!m && !m.esCheque && ((m.comisionPorcentaje ?? 0) > 0 || (m.diasAcreditacion ?? 0) > 0)

/**
 * Los medios que un cobro o un pago puede ofrecer, según las cuentas propias que el usuario opera
 * (`GET /cuentas-corrientes/propias/para-cobrar`, que el servidor ya recorta: quien está limitado a su depósito
 * recibe solo el efectivo de su depósito). Misma regla que `mediosOperables` de la web.
 *
 * Auditoría 11, dueño: "Bloquear todo, como está" (banco) y "Misma regla que el banco" (cartera de cheques): cobrar o
 * pagar contra un banco, una tarjeta o la cartera le da 403 `SinPermiso` a ese usuario. Si en la lista no hay ninguna
 * cuenta que no sea de efectivo:
 * - no se ofrece un medio cheque: el cheque entra o sale por la cartera;
 * - no se ofrece un medio con cuenta por defecto: sin cuenta elegida el servidor cae en ese default.
 * Quedan el efectivo, la tarjeta que entra al acreditarse y el medio sin cuenta por defecto.
 *
 * Una lista desconocida (`undefined`: cargando o con error) o vacía no saca nada: decide el servidor y su 403 le llega
 * al usuario con `mensajeDelServidor`. El medio elegido se conserva siempre, para que uno precargado no desaparezca.
 */
export function mediosOperables<M extends MedioConCondiciones>(
  medios: readonly M[],
  cuentasOperables: readonly Pick<CuentaParaCobrar, 'esCuentaCajaEfectivo'>[] | undefined,
  contraparte: Contraparte,
  seleccionadoId?: string | null,
): M[] {
  if (!cuentasOperables || cuentasOperables.length === 0) return [...medios]
  const operaCuentasSinEfectivo = cuentasOperables.some(c => !c.esCuentaCajaEfectivo)
  return medios.filter(m => {
    if (seleccionadoId && m.id === seleccionadoId) return true
    if (m.requiereCaja || entraAlAcreditarse(m, contraparte)) return true
    if (m.esCheque || m.cuentaPropiaDefaultId) return operaCuentasSinEfectivo
    return true
  })
}
