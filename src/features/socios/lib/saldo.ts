export type LadoDelSaldo = 'cliente' | 'proveedor'

export interface SaldoEnPalabras {
  palabra: 'Me debe' | 'Le debo' | 'Al día' | 'A favor'
  /** Siempre positivo: el sentido lo dice la palabra. */
  monto: number
}

/** El saldo neto: "A favor" solo aparece cuando el servidor manda la deuda y el saldo a favor por separado. */
type SaldoNeto = SaldoEnPalabras & { palabra: Exclude<SaldoEnPalabras['palabra'], 'A favor'> }

/**
 * El saldo del servidor dicho en palabras. En un cliente, positivo es lo que me debe; en un proveedor,
 * positivo es lo que le debo (misma convención que la web).
 */
export function saldoEnPalabras(saldo: number, lado: LadoDelSaldo): SaldoNeto {
  if (saldo === 0) return { palabra: 'Al día', monto: 0 }
  const meDebe = lado === 'cliente' ? saldo > 0 : saldo < 0
  return { palabra: meDebe ? 'Me debe' : 'Le debo', monto: Math.abs(saldo) }
}

export interface SaldosDelSocio {
  saldoAmount: number
  saldoTstAmount?: number
  saldoNormalAmount?: number
}

/**
 * Un renglón por sentido: si una cuenta debe y la otra tiene plata a favor van las dos, primero la deuda,
 * porque el total las compensa y podría decir "Al día" con una deuda abierta. Si no, solo el total.
 */
export function saldosEnPalabras({ saldoAmount, saldoTstAmount = 0, saldoNormalAmount = 0 }: SaldosDelSocio, lado: LadoDelSaldo): [SaldoNeto, SaldoNeto?] {
  const deuda = Math.max(saldoTstAmount, saldoNormalAmount)
  const aFavor = Math.min(saldoTstAmount, saldoNormalAmount)
  if (deuda > 0 && aFavor < 0) return [saldoEnPalabras(deuda, lado), saldoEnPalabras(aFavor, lado)]
  return [saldoEnPalabras(saldoAmount, lado)]
}

export interface SaldosDelProveedor extends SaldosDelSocio {
  /** Lo que le debemos, sin descontarle lo que nos debe (S13). */
  deudaAmount?: number
  /** Lo que tenemos a favor, en positivo. */
  saldoAFavorAmount?: number
}

/**
 * En las listas de proveedores manda lo que debemos; lo que tenemos a favor va aparte, nunca descontado. Un servidor
 * que todavía no separa los dos importes se dice como antes.
 */
export function saldosDelProveedor(saldos: SaldosDelProveedor): [SaldoEnPalabras, SaldoEnPalabras?] {
  const { deudaAmount, saldoAFavorAmount = 0 } = saldos
  if (deudaAmount === undefined) return saldosEnPalabras(saldos, 'proveedor')
  const aFavor: SaldoEnPalabras | undefined = saldoAFavorAmount > 0 ? { palabra: 'A favor', monto: saldoAFavorAmount } : undefined
  if (deudaAmount > 0) return [{ palabra: 'Le debo', monto: deudaAmount }, aFavor]
  return [aFavor ?? { palabra: 'Al día', monto: 0 }]
}
