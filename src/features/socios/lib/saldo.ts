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
