import { aSolicitudDeTarea, puedeAsignarTareas, tareaVacia, validarTarea, pideCliente, sePuedeRepetir } from '../tarea'

const CLIENTE = { id: 'c1', direccion: 'Mitre 123' }

describe('tarea nueva: las mismas reglas que la web', () => {
  it('entrega y cobro piden cliente; solo la general se repite', () => {
    expect(pideCliente('General')).toBe(false)
    expect(pideCliente('EntregaPendiente')).toBe(true)
    expect(pideCliente('CobroPendiente')).toBe(true)
    expect(sePuedeRepetir('General')).toBe(true)
    expect(sePuedeRepetir('EntregaPendiente')).toBe(false)
  })

  it('valida título (general), cliente (entrega y cobro) y monto no negativo', () => {
    expect(validarTarea(tareaVacia('2026-12-21'))).toEqual({ titulo: 'Poné un título.' })
    expect(validarTarea({ ...tareaVacia('2026-12-21'), tipoTarea: 'EntregaPendiente' })).toEqual({ cliente: 'Elegí un cliente.' })
    expect(validarTarea({ ...tareaVacia('2026-12-21'), tipoTarea: 'CobroPendiente', cliente: CLIENTE, monto: '-5' })).toEqual({ monto: 'El monto no puede ser negativo.' })
    expect(validarTarea({ ...tareaVacia('2026-12-21'), tipoTarea: 'CobroPendiente', cliente: CLIENTE, monto: '' })).toEqual({})
  })

  it('una general viaja como evento manual personal, sin aviso y en el depósito de la sesión', () => {
    expect(aSolicitudDeTarea({ ...tareaVacia('2026-12-21'), titulo: ' Contar bultos ', detalle: 'Entrada' }, 'dep1')).toEqual({
      tipo: 'Manual',
      titulo: 'Contar bultos',
      descripcion: 'Entrada',
      fechaInicio: '2026-12-21',
      visibilidad: 'Personal',
      avisarDiasAntes: 0,
      tipoTarea: 'General',
      depositoId: 'dep1',
    })
  })

  it('un cobro arma el título con la dirección, manda cliente y monto, y no se repite', () => {
    const s = aSolicitudDeTarea({ ...tareaVacia('2026-12-21'), tipoTarea: 'CobroPendiente', cliente: CLIENTE, monto: '1500.5', repeticion: 'Semanal' }, 'dep1')
    expect(s).toMatchObject({ titulo: 'Cobro pendiente: Mitre 123', socioComercialId: 'c1', montoEstimado: 1500.5, tipoTarea: 'CobroPendiente' })
    expect(s.recurrencia).toBeUndefined()
  })

  it('una general semanal o mensual manda la recurrencia; con asignado manda asignadosIds', () => {
    const s = aSolicitudDeTarea({ ...tareaVacia('2026-12-21'), titulo: 'x', repeticion: 'Mensual', asignadoId: 'u2' }, 'dep1')
    expect(s.recurrencia).toEqual({ frecuencia: 'Mensual', intervalo: 1 })
    expect(s.asignadosIds).toEqual(['u2'])
  })

  it('asignar a otro depende de CAP_ASIGNAR_TAREAS, nunca del rol', () => {
    expect(puedeAsignarTareas([{ module: 'CAP_ASIGNAR_TAREAS', canRead: true }] as never)).toBe(true)
    expect(puedeAsignarTareas([{ module: 'MOD_VENTAS', canRead: true }] as never)).toBe(false)
    expect(puedeAsignarTareas(undefined)).toBe(false)
  })
})

describe('monto del cobro: miles con punto, decimales con coma (MF-02)', () => {
  const cobro = (monto: string) => ({ ...tareaVacia('2026-12-21'), tipoTarea: 'CobroPendiente' as const, cliente: CLIENTE, monto })

  it.each([
    ['1.500', 1500],
    ['1.500,50', 1500.5],
    ['1500', 1500],
    ['1500,5', 1500.5],
  ])('"%s" viaja como %p', (texto, monto) => {
    expect(validarTarea(cobro(texto))).toEqual({})
    expect(aSolicitudDeTarea(cobro(texto), 'dep1').montoEstimado).toBe(monto)
  })

  it('vacío no viaja; lo que no es un número no pasa', () => {
    expect(aSolicitudDeTarea(cobro(''), 'dep1')).not.toHaveProperty('montoEstimado')
    expect(validarTarea(cobro('1,2,3'))).toEqual({ monto: 'El monto no puede ser negativo.' })
  })
})
