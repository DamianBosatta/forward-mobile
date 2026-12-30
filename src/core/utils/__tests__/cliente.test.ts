import { direccionConLocalidad } from '../cliente'

describe('direccionConLocalidad', () => {
  it.each([
    ['Ruta 88 km 6', 'Batán', 'Ruta 88 km 6, Batán'],
    ['Alem 100, Mar del Plata', 'Mar del Plata', 'Alem 100, Mar del Plata'],
    ['Alem 100, BATAN, Buenos Aires', 'Batán', 'Alem 100, BATAN, Buenos Aires'],
    // "Mar del Plata 200" es una calle, no la localidad.
    ['Mar del Plata 200', 'Mar del Plata', 'Mar del Plata 200, Mar del Plata'],
    [' Alem 100 ', null, 'Alem 100'],
    [null, 'Batán', 'Batán'],
    [undefined, undefined, ''],
  ])('%s + %s → %s', (direccion, localidad, esperado) => {
    expect(direccionConLocalidad(direccion, localidad)).toBe(esperado)
  })
})
