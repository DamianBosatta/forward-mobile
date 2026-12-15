import { stockEnBultos } from '../../lib/stockEnBultos'

describe('stockEnBultos: el bulto manda sobre la unidad', () => {
  it.each([
    [148, 12, '12 bultos + 4 u.'],
    [12, 12, '1 bulto'],
    [108, 12, '9 bultos'],
    [4, 12, '4 u.'],
    [0, 12, '0 u.'],
    [30, 1, '30 u.'],
    [30, null, '30 u.'],
    [30, undefined, '30 u.'],
  ])('%s unidades con bulto de %s → "%s"', (unidades, bulto, esperado) => {
    expect(stockEnBultos(unidades, bulto)).toBe(esperado)
  })
})
