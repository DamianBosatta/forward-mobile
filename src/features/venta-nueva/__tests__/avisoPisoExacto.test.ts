import { avisoPiso } from '../lib/linea'

// MA-07: el precio efectivo se compara contra el costo directo exacto y SIN redondear, como el servidor
// (ItemFloorEvaluation: "compared UNROUNDED"), con libs/reglas/dinero (X10) en vez de coma flotante.
describe('avisoPiso compara el precio efectivo exacto (MA-07)', () => {
  const producto = (costoDirecto: number | null) => ({ costoDirecto, precioMinimoRentable: null })

  it('0,70 con 5 % es 0,665 justo: con costo 0,665 no está debajo del costo (en coma flotante daba 0,66499…)', () => {
    expect(avisoPiso(producto(0.665), 0.7, 5)).toBeNull()
  })

  it('sin redondear: 4,35 con 10 % es 3,915, debajo de un costo de 3,92 (redondeado a 3,92 no avisaría)', () => {
    expect(avisoPiso(producto(3.92), 4.35, 10)).toBe('rojo')
  })

  it('sin costo directo no avisa nada', () => {
    expect(avisoPiso(producto(null), 4.35, 10)).toBeNull()
  })
})
