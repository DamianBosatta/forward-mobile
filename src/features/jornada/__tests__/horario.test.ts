import { cierreAutomaticoDe, recordatorioDe, textoDeDuracion } from '../lib/horario'

const ar = (hhmm: string, dia = '2026-12-21') => Date.parse(`${dia}T${hhmm}:00-03:00`)

it.each([
  ['08:04', ar('21:00')], ['20:59', ar('21:00')], ['21:00', ar('00:00', '2026-12-22')], ['23:10', ar('00:00', '2026-12-22')], ['00:00', ar('21:00')],
])('empezada a las %s se cierra sola a la hora que toca', (hora, cierre) => {
  expect(cierreAutomaticoDe(ar(hora))).toBe(cierre)
})

it('el recordatorio es a las 20:30, y no hay si empezó después de esa hora', () => {
  expect(recordatorioDe(ar('08:04'), ar('21:00'), '20:30')).toBe(ar('20:30'))
  expect(recordatorioDe(ar('20:40'), ar('21:00'), '20:30')).toBeNull()
  expect(recordatorioDe(ar('08:04'), ar('21:00'), '')).toBeNull()
})

it('la duración se lee en horas y minutos', () => {
  expect(textoDeDuracion(ar('17:32') - ar('08:04'))).toBe('9 h 28 min')
  expect(textoDeDuracion(45 * 60_000)).toBe('45 min')
  expect(textoDeDuracion(2 * 3_600_000)).toBe('2 h')
})
