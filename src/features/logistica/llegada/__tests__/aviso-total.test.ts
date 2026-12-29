import * as Notifications from 'expo-notifications'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { useHojaRutaGuardada, type ActiveHojaRuta } from '../../store/hojaRutaGuardada.store'
import { useParadasPospuestas } from '../../store/paradasPospuestas.store'
import { rutaGuardada } from '../../consola/llegadaDeParada'
import { avisarSiLlego } from '../avisoDeLlegada'

/** S10: a lo largo de todo el viaje el aviso dice 1..M, con el mismo M que la pantalla del viaje. */
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  AndroidNotificationVisibility: { PRIVATE: 2 },
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  scheduleNotificationAsync: jest.fn(async () => 'x'),
  dismissNotificationAsync: jest.fn(async () => {}),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}))
const notis = Notifications as jest.Mocked<typeof Notifications>
type Tipo = 'e' | 'c' | 's'
const base = (id: string, orden: number) => ({ id, orden, estado: 1, direccion: `Calle ${id}`, latitud: -38 + orden / 10, longitud: -57.55 })
/** `ordenes`: the kind of each stop in the order of the trip. */
const viaje = (ruta: string, resueltas: number) => {
  const paradas = [...ruta].map((t, i) => ({ t: t as Tipo, ...base(`${t}${i + 1}`, i + 1), estado: i < resueltas ? (i % 2 ? 3 : 2) : 1 }))
  const de = (t: Tipo) => paradas.filter((p) => p.t === t)
  return {
    id: 'h1', estado: 2,
    detalles: de('e').map((p) => ({ ...p, clienteNombre: `Cliente ${p.id}`, ventaId: p.id, telefono: '' })),
    paradasCobro: de('c').map((p) => ({ ...p, clienteId: p.id, clienteNombre: `Nora ${p.id}`, saldoEsperado: 1 })),
    paradasProveedor: de('s').map((p) => ({ ...p, proveedorNombre: `Molino ${p.id}`, tarea: 1 })),
  } as unknown as ActiveHojaRuta
}

beforeEach(() => {
  useAuthStore.setState({ user: { id: 'u1' }, isAuthenticated: true } as never)
  useParadasPospuestas.getState().olvidarTodo()
  jest.clearAllMocks()
})

it.each(['eee', 'eecc', 'ecesc', 'sece', 'ces', 'eees', 'eecs', 'c', 'cc', 's', 'e'])('viaje %s: "Parada N de M" va de 1 a M y el avance cuenta lo mismo', async (ruta) => {
  const dichos: string[] = []
  const avances: number[][] = []
  for (let hechas = 0; hechas < ruta.length; hechas++) {
    storage.remove('aviso-llegada')
    useHojaRutaGuardada.getState().guardar(viaje(ruta, hechas))
    await avisarSiLlego('u1', 'h1', [{ latitud: -38 + (hechas + 1) / 10, longitud: -57.55, precisionMetros: 5, registradaEn: '2026-12-24T12:00:00Z' }] as never)
    const { resumen } = rutaGuardada('u1', useHojaRutaGuardada.getState().hoja!)
    avances.push([resumen.paradasHechas, resumen.totalParadas])
    dichos.push(String(notis.scheduleNotificationAsync.mock.calls.at(-1)?.[0].content.body).split(' · ')[1])
    jest.clearAllMocks()
  }
  expect(dichos).toEqual([...ruta].map((_, i) => `Parada ${i + 1} de ${ruta.length}`))
  expect(avances).toEqual([...ruta].map((_, i) => [i, ruta.length]))
  const fin = rutaGuardada('u1', viaje(ruta, ruta.length)).resumen
  expect([fin.paradasHechas, fin.totalParadas]).toEqual([ruta.length, ruta.length])
})
