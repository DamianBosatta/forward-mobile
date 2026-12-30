import { saldoEnPalabras } from '../lib/saldo'

describe('saldoEnPalabras: quién le debe a quién (S1)', () => {
  it.each([
    ['cliente', 89400, 'Me debe', 89400],
    ['cliente', -12500, 'Le debo', 12500],
    ['proveedor', 482300, 'Le debo', 482300],
    ['proveedor', -18000, 'Me debe', 18000],
    ['cliente', 0, 'Al día', 0],
    ['proveedor', 0, 'Al día', 0],
    ['proveedor', -0, 'Al día', 0],
  ] as const)('%s con saldo %d: %s', (lado, saldo, palabra, monto) => {
    expect(saldoEnPalabras(saldo, lado)).toEqual({ palabra, monto })
  })
})
