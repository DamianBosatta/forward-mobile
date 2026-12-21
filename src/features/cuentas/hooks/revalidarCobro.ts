import { quitarLinea, lineasDelCobro } from '../lib/lineasCobro'
import type { FormCobro } from '../lib/cobro'

export interface Vigente {
  /** Ids de los medios que hoy se pueden completar (`useMediosOperables`, regla L73). */
  medios: ReadonlySet<string>
  /** Ids de las cuentas donde hoy puede entrar una transferencia; `undefined` = no se sabe (cargando o con error): no se saca nada. */
  cuentas?: ReadonlySet<string>
}

/**
 * Un borrador de cobro o pago viejo contra lo de hoy: plata, así que lo que ya no vale se saca y se avisa, nunca se
 * manda en silencio. Se quita todo medio que ya no se puede operar (queda el resto del cobro), la cuenta que ya no
 * está (la de cualquier línea) y el depósito (la caja la decide `useCajaDelCobro` al registrar, con la sesión de ahora).
 */
export function revalidarCobro(f: FormCobro, vigente: Vigente): { f: FormCobro; cambios: string[] } {
  let r: FormCobro = { ...f, depositoId: null }
  const cambios: string[] = []
  const lineas = lineasDelCobro(r)
  // De atrás para adelante: quitar una línea corre las siguientes.
  const sacadas = [...lineas].reverse().filter(l => !vigente.medios.has(l.medioPagoId))
  for (const l of sacadas) r = quitarLinea(r, l.indice)
  if (sacadas.length > 0) {
    cambios.push(sacadas.length === 1 ? 'Sacamos un medio de pago que ya no está disponible.' : `Sacamos ${sacadas.length} medios de pago que ya no están disponibles.`)
  }
  const cuentas = vigente.cuentas
  const yaNoEsta = (id: string | null | undefined) => !!id && !!cuentas && !cuentas.has(id)
  if (yaNoEsta(r.cuentaPropiaId) || r.otrosMedios.some(o => yaNoEsta(o.cuentaPropiaId))) {
    r = {
      ...r,
      cuentaPropiaId: yaNoEsta(r.cuentaPropiaId) ? null : r.cuentaPropiaId,
      otrosMedios: r.otrosMedios.map(o => (yaNoEsta(o.cuentaPropiaId) ? { ...o, cuentaPropiaId: null } : o)),
    }
    cambios.push('La cuenta donde iba a entrar ya no está disponible: elegila de nuevo.')
  }
  return { f: r, cambios }
}
