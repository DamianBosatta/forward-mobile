import { precioFromPct } from '../lib/descuentos'

// MA-07: el precio con descuento se calcula con libs/reglas/dinero (X10), medio hacia afuera del cero, como el servidor.
describe('precioFromPct sin coma flotante (MA-07)', () => {
  it('0,70 con 5 % da 0,67 (0,665 redondeado), no 0,66 por el error de coma flotante', () => {
    expect(precioFromPct(0.7, 5)).toBe(0.67)
  })

  it('4,35 con 10 % da 3,92 (3,915 redondeado)', () => {
    expect(precioFromPct(4.35, 10)).toBe(3.92)
  })

  it('montos normales dan lo mismo que antes', () => {
    expect(precioFromPct(1000, 15)).toBe(850)
    expect(precioFromPct(19.99, 0)).toBe(19.99)
  })
})
