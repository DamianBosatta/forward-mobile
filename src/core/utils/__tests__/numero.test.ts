import { formatearNumero, leerDecimal, leerNumero } from '../numero'

describe('formatearNumero (es-AR)', () => {
  it('miles con punto y decimales con coma, hasta 2 por defecto', () => {
    expect(formatearNumero(2880)).toBe('2.880')
    expect(formatearNumero(12.345)).toBe('12,35')
  })
  it('permite fijar los decimales', () => {
    expect(formatearNumero(12.3, { minimo: 1, maximo: 1 })).toBe('12,3')
    expect(formatearNumero(1234.6, { maximo: 0 })).toBe('1.235')
  })
})

describe('leerNumero: el punto de miles y la coma decimal', () => {
  it.each([
    ['1.500', 1500],
    ['1.500,50', 1500.5],
    ['1500', 1500],
    ['1500,5', 1500.5],
    ['2.5', 2.5],
    ['2,5', 2.5],
    ['2.50', 2.5],
    ['', null],
    ['-5', null],
    ['.5', null],
  ])('"%s" es %p', (texto, valor) => {
    expect(leerNumero(texto)).toBe(valor)
  })

  it.each([
    [',5', 0.5],
    ['.5', 0.5],
    [' 1.500 ', 1500],
    ['', null],
    ['.', null],
    ['-,5', null],
  ])('leerDecimal acepta además empezar por el separador: "%s" es %p', (texto, valor) => {
    expect(leerDecimal(texto)).toBe(valor)
  })
})
