import { armarCobro, IMPUTADO_DE_MAS, type FormCobro } from '../lib/cobro'
import { faltaParaLaMeta, formCobroVacio, totalDelCobro } from '../lib/lineasCobro'

const otro = (monto: string) => ({ medioPagoId: 'm-tr', monto, esCheque: false, requiereCaja: false })
const form = (monto: string, otros: string[] = [], extra: Partial<FormCobro> = {}): FormCobro => ({
  ...formCobroVacio(),
  medioPagoId: 'm-tr',
  monto,
  otrosMedios: otros.map(otro),
  ...extra,
})

describe('sumas del cobro sin error de coma flotante (MA-06)', () => {
  it('0,1 + 0,2 suma exactamente 0,3', () => {
    expect(totalDelCobro(form('0,1', ['0,2']))).toBe(0.3)
  })

  it('diez líneas de 0,1 suman exactamente 1', () => {
    expect(totalDelCobro(form('0,1', Array(9).fill('0,1')))).toBe(1)
  })

  it('montos normales dan el mismo total que antes', () => {
    expect(totalDelCobro(form('30.000', ['1.234,56', '86.400']))).toBe(117634.56)
  })

  it('lo que falta para la meta: 0,8 cubierto con 0,7 + 0,1 es cero, no un resto de coma flotante', () => {
    expect(faltaParaLaMeta(0.8, totalDelCobro(form('0,7', ['0,1'])))).toBe(0)
    expect(faltaParaLaMeta(1000, 999.9)).toBe(0.1)
    expect(faltaParaLaMeta(100, 250)).toBe(0)
  })

  it('imputar exactamente el total se acepta aunque las partes sean 0,1 + 0,2', () => {
    const r = armarCobro('c1', form('0,1', ['0,2'], { imputaciones: { d1: '0,1', d2: '0,1', d3: '0,1' } }))
    expect('payload' in r && r.payload.imputaciones).toEqual([
      { documentoId: 'd1', monto: 0.1 },
      { documentoId: 'd2', monto: 0.1 },
      { documentoId: 'd3', monto: 0.1 },
    ])
  })

  it('imputar más que el total no pasa, aunque sea menos de medio centavo', () => {
    expect(armarCobro('c1', form('0,3', [], { imputaciones: { d1: '0,301' } }))).toEqual({ error: IMPUTADO_DE_MAS })
    expect(armarCobro('c1', form('0,1', ['0,2'], { imputaciones: { d1: '0,31' } }))).toEqual({ error: IMPUTADO_DE_MAS })
  })

  it('el cuerpo manda los montos de cada línea tal como se cargaron', () => {
    const r = armarCobro('c1', form('0,1', ['0,2']))
    expect('payload' in r && r.payload.lineas).toEqual([{ medioPagoId: 'm-tr', monto: 0.1 }, { medioPagoId: 'm-tr', monto: 0.2 }])
  })
})

describe('moneda del cobro (MF-06: "No, solo pesos")', () => {
  it('el cobro de varias líneas siempre va en pesos', () => {
    const r = armarCobro('c1', form('100', ['50']))
    expect('payload' in r && r.payload.moneda).toBe('ARS')
  })

  it('el cobro de un medio también va en pesos', () => {
    const r = armarCobro('c1', form('100'), 'k-1')
    expect('payload' in r && r.payload.moneda).toBe('ARS')
  })

  it('el pago a un proveedor también va en pesos', () => {
    const r = armarCobro('p1', form('100'), 'k-1', 'proveedor')
    expect('payload' in r && r.payload.moneda).toBe('ARS')
  })
})

describe('escala del cobro: hasta 2 decimales, como guarda la base (MF-03)', () => {
  it('el monto con 3 decimales no se manda: lo dice antes del servidor', () => {
    expect(armarCobro('c1', form('10,555'))).toEqual({ error: 'El monto admite hasta 2 decimales.' })
  })

  it('una línea de otro medio con 3 decimales tampoco', () => {
    expect(armarCobro('c1', form('10', ['0,005']))).toEqual({ error: 'Cada monto admite hasta 2 decimales.' })
  })

  it('un monto imputado con 3 decimales tampoco', () => {
    expect(armarCobro('c1', form('10', [], { imputaciones: { d1: '1,005' } }))).toEqual({ error: 'Cada monto imputado admite hasta 2 decimales.' })
  })

  it('con 2 decimales se arma como siempre', () => {
    const r = armarCobro('c1', form('10,55', ['0,05'], { imputaciones: { d1: '1,05' } }))
    expect(r).toMatchObject({ payload: { lineas: [{ monto: 10.55 }, { monto: 0.05 }], imputaciones: [{ documentoId: 'd1', monto: 1.05 }] } })
  })
})
