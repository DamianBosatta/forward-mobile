import { saldosDelProveedor } from '@/features/socios/lib/saldo'

// Lo que las pantallas de proveedores no prueban: sin nada abierto y un servidor que no separa los importes.
it.each([
  ['cero', { saldoAmount: 0, deudaAmount: 0, saldoAFavorAmount: 0 }, [['Al día', 0]]],
  ['servidor viejo', { saldoAmount: 820 }, [['Le debo', 820]]],
  ['servidor viejo, dos cuentas', { saldoAmount: 700, saldoTstAmount: 1000, saldoNormalAmount: -300 }, [['Le debo', 1000], ['Me debe', 300]]],
])('S13: %s', (_n, saldos, esperado) => {
  expect(saldosDelProveedor(saldos).filter(Boolean).map((x) => [x!.palabra, x!.monto])).toEqual(esperado)
})
