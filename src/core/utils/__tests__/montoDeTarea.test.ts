import { aSolicitudDeTarea, tareaVacia, validarTarea } from '@/features/calendario/tarea'

const cobro = (monto: string) => ({ ...tareaVacia('2027-01-02'), tipoTarea: 'CobroPendiente' as const, cliente: { id: 'c', direccion: 'Alem 1' }, monto })

// Los casos que `features/calendario/__tests__/tareaNueva.test.ts` no tiene.
it.each([['1500.5', 1500.5], ['0,5', 0.5]])('S12: el cobro del calendario con "%s" viaja como %d', (monto, n) => {
  expect(validarTarea(cobro(monto))).toEqual({})
  expect(aSolicitudDeTarea(cobro(monto), 'd1')).toMatchObject({ montoEstimado: n })
})

it.each(['-5', 'abc', '1.50.0'])('S12: "%s" no se manda como monto', (monto) => {
  expect(validarTarea(cobro(monto)).monto).toBeTruthy()
})
