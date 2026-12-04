import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { formatearMonto } from '@/libs/reglas'
import { formatImporte } from '../formatImporte'

/**
 * MA-03 (auditoría 10): `formatImporte` no tiene su propia cuenta de dinero: redondea y escribe la cifra como
 * `formatearMonto` (la regla compartida con el backend). Solo suma lo suyo: guion sin dato, `centavos: false`,
 * el espacio duro y el código de la moneda (`USD`, que la app ya muestra así en todas las pantallas).
 */
interface FixtureDinero {
  casos: { nombre: string; entrada: string; formatear: string }[]
  conMoneda: { nombre: string; entrada: string; moneda: string; formatear: string }[]
}
const fixture = JSON.parse(
  readFileSync(join(__dirname, '../../../../../libs/reglas/fixtures/redondeo-y-formato.json'), 'utf8'),
) as FixtureDinero

const NBSP = ' '

/** La cifra de `formatearMonto` con el signo antes del símbolo, como lo escribe `formatImporte`. */
function esperado(valor: number, simbolo: string): string {
  const cifra = formatearMonto(valor)
  return cifra.startsWith('-') ? `-${simbolo}${NBSP}${cifra.slice(1)}` : `${simbolo}${NBSP}${cifra}`
}

describe('formatImporte da la misma cifra que formatearMonto en los casos compartidos', () => {
  for (const c of fixture.casos) {
    it(c.nombre, () => {
      const valor = Number(c.entrada)
      expect(formatImporte(valor)).toBe(esperado(valor, '$'))
      expect(formatImporte(valor).split(NBSP)[1]).toBe(c.formatear.replace(/^-/, ''))
    })
  }

  for (const c of fixture.conMoneda) {
    it(`con moneda: ${c.nombre}`, () => {
      const valor = Number(c.entrada)
      expect(formatImporte(valor, { moneda: c.moneda })).toBe(esperado(valor, c.moneda === 'ARS' ? '$' : c.moneda))
    })
  }
})

describe('lo propio de formatImporte', () => {
  it('sin dato muestra un guion', () => {
    expect(formatImporte(null)).toBe('—')
    expect(formatImporte(undefined, { moneda: 'USD' })).toBe('—')
    expect(formatImporte(Number.POSITIVE_INFINITY)).toBe('—')
  })

  it('un negativo que redondea a cero no lleva signo, con o sin centavos', () => {
    expect(formatImporte(-0.001)).toBe(`$${NBSP}0,00`)
    expect(formatImporte(-0.4, { centavos: false })).toBe(`$${NBSP}0`)
  })

  it('sin centavos redondea a la unidad con el medio hacia afuera del cero', () => {
    expect(formatImporte(2.5, { centavos: false })).toBe(`$${NBSP}3`)
    expect(formatImporte(-2.5, { centavos: false })).toBe(`-$${NBSP}3`)
    expect(formatImporte(1234567.4, { centavos: false })).toBe(`$${NBSP}1.234.567`)
  })

  it('un negativo con moneda lleva el signo antes del código', () => {
    expect(formatImporte(-1200, { moneda: 'USD' })).toBe(`-USD${NBSP}1.200,00`)
  })
})
