import { CERCA_METROS, LEJOS_METROS, metrosEntre, seguirCercania } from '../cercania'

/** One degree of latitude is 111,195 m: a point `metros` north of the stop. */
const PARADA = { latitud: -38, longitud: -57.55 }
const a = (metros: number, precisionMetros?: number) => ({ latitud: PARADA.latitud + metros / 111_195, longitud: PARADA.longitud, precisionMetros, registradaEn: '2026-12-24T12:00:00Z' })
const pendientes = [{ visita: 'v1', punto: PARADA }]
const proxima = { visita: 'v1', marcada: false }
const pasar = (metros: (number | ReturnType<typeof a>)[], preguntadas: string[] = [], otro = {}) =>
  seguirCercania({ preguntadas, lecturas: metros.map((m) => (typeof m === 'number' ? a(m) : m)), pendientes, proxima, ...otro })

describe('when to ask "¿Llegaste a…?"', () => {
  it('measures metres', () => {
    expect(metrosEntre(PARADA, a(150))).toBeCloseTo(150, 0)
    expect(metrosEntre({ latitud: 0, longitud: 0 }, { latitud: 0, longitud: 1 })).toBeCloseTo(111_195, -1)
  })

  it('asks at 150 m or less of the next stop, not before', () => {
    expect([CERCA_METROS, LEJOS_METROS]).toEqual([150, 300])
    expect(pasar([151])).toEqual({ preguntadas: [], preguntar: false })
    expect(pasar([149])).toEqual({ preguntadas: ['v1'], preguntar: true })
  })

  it('a jitter at the border does not ask again', () => {
    const uno = pasar([149])
    expect(pasar([160, 140, 290, 100], uno.preguntadas)).toEqual({ preguntadas: ['v1'], preguntar: false })
  })

  it('after leaving beyond 300 m and coming back it asks again, also inside one batch', () => {
    expect(pasar([301], ['v1'])).toEqual({ preguntadas: [], preguntar: false })
    expect(pasar([301, 100], ['v1'])).toEqual({ preguntadas: ['v1'], preguntar: true })
  })

  it('passing by within one batch does not ask late', () => {
    expect(pasar([100, 500])).toEqual({ preguntadas: [], preguntar: false })
  })

  it('a reading with an accuracy worse than 100 m neither asks nor re-arms; without accuracy it counts', () => {
    expect(pasar([a(10, 101)]).preguntar).toBe(false)
    expect(pasar([a(900, 101)], ['v1']).preguntadas).toEqual(['v1'])
    expect(pasar([a(10, 100)]).preguntar).toBe(true)
  })

  it('a stop already marked is never asked, and undoing it at the door does not ask either', () => {
    const marcada = pasar([10], [], { proxima: { visita: 'v1', marcada: true } })
    expect(marcada).toEqual({ preguntadas: ['v1'], preguntar: false })
    expect(pasar([10], marcada.preguntadas).preguntar).toBe(false)
  })

  it('only the next stop is asked; without a next stop or without a point nothing is', () => {
    expect(pasar([10], [], { proxima: null }).preguntar).toBe(false)
    expect(pasar([10], [], { pendientes: [...pendientes, { visita: 'v2', punto: null }], proxima: { visita: 'v2', marcada: false } }).preguntar).toBe(false)
  })

  it('stops no longer pending are forgotten', () => {
    expect(pasar([], ['v1', 'vieja']).preguntadas).toEqual(['v1'])
  })
})
