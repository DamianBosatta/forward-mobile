import { diaBajoElDedo, motivoParaNoMover, resultadoDeSoltar, velocidadDeBorde } from '../arrastre'

const ZONAS = [
  { fecha: '2026-10-09', top: 0, alto: 100 },
  { fecha: '2026-10-10', top: 108, alto: 60 },
]

describe('arrastrar en la semana', () => {
  it('sabe qué día está bajo el dedo, también con lo que se movió el scroll', () => {
    expect(diaBajoElDedo(ZONAS, 50)).toBe('2026-10-09')
    expect(diaBajoElDedo(ZONAS, 120)).toBe('2026-10-10')
    expect(diaBajoElDedo(ZONAS, 104)).toBeNull()
    expect(diaBajoElDedo(ZONAS, 500)).toBeNull()
  })

  it('un día pasado no recibe, el mismo día no hace nada', () => {
    expect(resultadoDeSoltar('2026-10-10', '2026-10-08', '2026-10-09')).toBe('pasado')
    expect(resultadoDeSoltar('2026-10-10', '2026-10-10', '2026-10-09')).toBe('nada')
    expect(resultadoDeSoltar('2026-10-10', null, '2026-10-09')).toBe('nada')
    expect(resultadoDeSoltar('2026-10-07', '2026-10-09', '2026-10-09')).toBe('mover')
  })

  it('cerca de un borde la lista corre sola, más rápido cuanto más cerca', () => {
    expect(velocidadDeBorde(400, 100, 700)).toBe(0)
    expect(velocidadDeBorde(140, 100, 700)).toBeLessThan(0)
    expect(velocidadDeBorde(690, 100, 700)).toBeGreaterThan(velocidadDeBorde(650, 100, 700))
    expect(velocidadDeBorde(50, 100, 700)).toBe(velocidadDeBorde(100, 100, 700))
  })

  it.each([
    [{ motivoNoSeMueve: 'Hecha' }, 'Esta tarea ya está hecha: no se puede reprogramar.'],
    [{ motivoNoSeMueve: 'EnViaje' }, 'Esta tarea está cargada en un viaje. Sacala del viaje antes de reprogramarla.'],
    [{ motivoNoSeMueve: 'SinPermiso', tipoTarea: 'General' }, 'No podés modificar esta tarea.'],
    [{ motivoNoSeMueve: 'SinPermiso' }, 'No podés modificar este evento.'],
    [{ motivoNoSeMueve: 'Automatico', tipo: 'VencimientoCompra' }, 'Esta fecha viene de la compra: se cambia desde Compras.'],
    [{ motivoNoSeMueve: 'Automatico', tipo: 'ChequeEmitido' }, 'Esta fecha viene del cheque: se cambia desde Cheques.'],
    [{ motivoNoSeMueve: 'Automatico', tipo: 'ServicioRecurrente' }, 'Esta fecha viene de otra pantalla: se cambia desde ahí.'],
    [{ motivoNoSeMueve: null }, null],
  ])('%j explica por qué no se mueve', (over, texto) => {
    expect(motivoParaNoMover({ puedeMover: false, tipo: 'Manual', ...over } as never)).toBe(texto)
  })

  it('lo que se puede mover no tiene motivo', () => {
    expect(motivoParaNoMover({ puedeMover: true, motivoNoSeMueve: null, tipo: 'Manual' } as never)).toBeNull()
  })
})
