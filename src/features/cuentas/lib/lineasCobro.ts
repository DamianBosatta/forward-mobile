import { diaArgentina } from '@/core/utils/fecha'
import { leerNumero } from '@/core/utils/numero'
import { redondear2, sumarMontos } from '@/libs/reglas/dinero'
import { armarCobro, mostrarFecha, type FormCobro, type OtroMedio } from './cobro'

/** El formulario de un cobro nuevo: sin medio, sin monto y las fechas del cheque en el día de hoy. */
export function formCobroVacio(): FormCobro {
  const hoy = mostrarFecha(diaArgentina(Date.now()))
  return {
    monto: '',
    medioPagoId: null,
    esCheque: false,
    requiereCaja: false,
    entraAlAcreditarse: false,
    depositoId: null,
    referencia: '',
    cheque: { numero: '', banco: '', titular: '', emision: hoy, pago: hoy },
    cuentaPropiaId: null,
    comprobanteUrl: null,
    chequeFotoUrl: null,
    imputaciones: null,
    otrosMedios: [],
  }
}

/**
 * Una línea de la lista de medios del cobro en pasos (paso 3, "Medios"). La línea 0 es el primer medio del
 * formulario (el único con datos del cheque); las demás son los `otrosMedios` del cobro combinado. Todas llevan
 * su cuenta donde entró y la foto de su comprobante. El formulario sigue siendo el mismo `FormCobro` que arma `armarCobro`.
 */
export interface LineaDelCobro {
  indice: number
  medioPagoId: string
  monto: string
  esCheque: boolean
  requiereCaja: boolean
}

/** Lo que se edita en la pantalla "Medio y monto": el medio, su monto, su cuenta, su comprobante y, solo en la línea 0, el cheque. */
export type BorradorMedio = Pick<FormCobro, 'medioPagoId' | 'monto' | 'esCheque' | 'requiereCaja' | 'entraAlAcreditarse' | 'cheque' | 'cuentaPropiaId' | 'comprobanteUrl' | 'chequeFotoUrl'>

export function lineasDelCobro(f: FormCobro): LineaDelCobro[] {
  if (!f.medioPagoId) return []
  const primera: LineaDelCobro = { indice: 0, medioPagoId: f.medioPagoId, monto: f.monto, esCheque: f.esCheque, requiereCaja: f.requiereCaja }
  const otras = f.otrosMedios.flatMap((o, i) =>
    o.medioPagoId ? [{ indice: i + 1, medioPagoId: o.medioPagoId, monto: o.monto, esCheque: o.esCheque, requiereCaja: o.requiereCaja }] : [],
  )
  return [primera, ...otras]
}

/** Alguna línea es un cheque: el cheque va en un cobro de un solo medio, así que no se agrega otro. */
export const hayCheque = (f: FormCobro) => f.esCheque || f.otrosMedios.some(o => o.esCheque)

/** Lo que se suma: el monto de cada línea (sin negativos), en decimal exacto: 0,1 + 0,2 da 0,3. */
export const totalDelCobro = (f: FormCobro) =>
  sumarMontos([leerNumero(f.monto) ?? 0, ...f.otrosMedios.map(o => Math.max(leerNumero(o.monto) ?? 0, 0))])

/** Lo que falta para la meta del cobro (vencido o saldo), al centavo: cubierta exacta da 0, no un resto de coma flotante. */
export const faltaParaLaMeta = (meta: number, total: number) => Math.max(redondear2(meta - total), 0)

const borradorVacio = (): BorradorMedio => ({
  medioPagoId: null,
  monto: '',
  esCheque: false,
  requiereCaja: false,
  entraAlAcreditarse: false,
  cheque: formCobroVacio().cheque,
  cuentaPropiaId: null,
  comprobanteUrl: null,
  chequeFotoUrl: null,
})

/** El borrador para editar la línea `indice`, o uno vacío para una línea nueva (`null`). */
export function borradorDe(f: FormCobro, indice: number | null): BorradorMedio {
  if (indice === null) return borradorVacio()
  if (indice === 0) {
    const { medioPagoId, monto, esCheque, requiereCaja, entraAlAcreditarse, cheque, cuentaPropiaId, comprobanteUrl, chequeFotoUrl } = f
    return { medioPagoId, monto, esCheque, requiereCaja, entraAlAcreditarse, cheque, cuentaPropiaId, comprobanteUrl, chequeFotoUrl }
  }
  const o = f.otrosMedios[indice - 1]
  return { ...borradorVacio(), ...otroMedioABorrador(o) }
}

/** Lo que una de las otras líneas guarda, en la forma del borrador; un borrador viejo sin cuenta ni foto trae null. */
const otroMedioABorrador = (o: OtroMedio) => ({
  medioPagoId: o.medioPagoId,
  monto: o.monto,
  esCheque: o.esCheque,
  requiereCaja: o.requiereCaja,
  entraAlAcreditarse: !!o.entraAlAcreditarse,
  cuentaPropiaId: o.cuentaPropiaId ?? null,
  comprobanteUrl: o.comprobanteUrl ?? null,
})

/** La línea nueva o editada es la primera del formulario (la que lleva sus datos propios). */
export const esPrimeraLinea = (f: FormCobro, indice: number | null) => indice === 0 || (indice === null && !f.medioPagoId)

/** Guarda el borrador en el formulario: en la línea 0, en una de las otras o como una línea nueva al final. */
export function aplicarBorrador(f: FormCobro, indice: number | null, b: BorradorMedio): FormCobro {
  if (esPrimeraLinea(f, indice)) return { ...f, ...b }
  const otro: OtroMedio = {
    medioPagoId: b.medioPagoId, monto: b.monto, esCheque: b.esCheque, requiereCaja: b.requiereCaja, entraAlAcreditarse: b.entraAlAcreditarse, cuentaPropiaId: b.cuentaPropiaId, comprobanteUrl: b.comprobanteUrl,
  }
  if (indice === null) return { ...f, otrosMedios: [...f.otrosMedios, otro] }
  return { ...f, otrosMedios: f.otrosMedios.map((o, j) => (j === indice - 1 ? otro : o)) }
}

/** Quita una línea. Sin la primera, la siguiente pasa a ser la primera con su cuenta y su comprobante (el cheque no se combina). */
export function quitarLinea(f: FormCobro, indice: number): FormCobro {
  if (indice > 0) return { ...f, otrosMedios: f.otrosMedios.filter((_, j) => j !== indice - 1) }
  const [siguiente, ...resto] = f.otrosMedios
  const vacio = borradorVacio()
  if (!siguiente) return { ...f, ...vacio }
  return { ...f, ...vacio, ...otroMedioABorrador(siguiente), otrosMedios: resto }
}

/**
 * Por qué el borrador todavía no se puede agregar (o `null` si se puede). Usa `armarCobro` sobre un cobro de
 * esa sola línea: los mismos textos y la misma regla del monto, el medio y el cheque. Las otras líneas no llevan
 * datos de cheque (el cheque no se combina): ahí solo se piden el medio y el monto, y el aviso sale en el paso 3.
 */
export function errorDelBorrador(f: FormCobro, indice: number | null, b: BorradorMedio): string | null {
  const primera = esPrimeraLinea(f, indice)
  const prueba: FormCobro = { ...f, ...b, esCheque: primera && b.esCheque, imputaciones: null, otrosMedios: [] }
  const r = armarCobro('prueba', prueba)
  return 'error' in r ? r.error : null
}
