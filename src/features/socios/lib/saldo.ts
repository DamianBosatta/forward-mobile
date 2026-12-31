export type LadoDelSaldo = 'cliente' | 'proveedor'

export interface SaldoEnPalabras {
  palabra: 'Me debe' | 'Le debo' | 'Al día'
  /** Siempre positivo: el sentido lo dice la palabra. */
  monto: number
}

/**
 * El saldo del servidor dicho en palabras. En un cliente, positivo es lo que me debe; en un proveedor,
 * positivo es lo que le debo (misma convención que la web).
 */
export function saldoEnPalabras(saldo: number, lado: LadoDelSaldo): SaldoEnPalabras {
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
export function saldosEnPalabras({ saldoAmount, saldoTstAmount = 0, saldoNormalAmount = 0 }: SaldosDelSocio, lado: LadoDelSaldo): [SaldoEnPalabras, SaldoEnPalabras?] {
  const deuda = Math.max(saldoTstAmount, saldoNormalAmount)
  const aFavor = Math.min(saldoTstAmount, saldoNormalAmount)
  if (deuda > 0 && aFavor < 0) return [saldoEnPalabras(deuda, lado), saldoEnPalabras(aFavor, lado)]
  return [saldoEnPalabras(saldoAmount, lado)]
}
