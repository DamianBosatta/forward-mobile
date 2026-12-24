import { Platform } from 'react-native'
import * as Notifications from 'expo-notifications'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { encolarAccion, leerCola, quitarDeCola, type DatosAccion } from '../../cola/colaConsola'
import { callarAvisoDeLlegada, deshacerLlegada, marcarLlegada } from '../../consola/llegadaDeParada'
import { useHojaRutaGuardada, type ActiveHojaRuta } from '../../store/hojaRutaGuardada.store'
import { useParadasPospuestas } from '../../store/paradasPospuestas.store'
import { ACCION_LLEGUE, ACCION_TODAVIA_NO, CANAL_LLEGADA, atenderAvisoDeLlegada, avisarSiLlego } from '../avisoDeLlegada'
import { useParadaPedida } from '../paradaPedida.store'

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
/** Registered once per process, on the first notice: kept before the mocks are cleared. */
let oyente: ((r: never) => void) | undefined

const U = 'u1'
const punto = (metros: number) => ({ latitud: -38 + metros / 111_195, longitud: -57.55 })
const leer = (metros: number) => ({ ...punto(metros), precisionMetros: 10, registradaEn: '2026-12-24T12:00:00Z' })
const entrega = (id: string, orden: number, metros: number, o = {}) => ({
  id, orden, ventaId: `v-${id}`, clienteId: `c-${id}`, clienteNombre: `Cliente ${id}`, direccion: `Calle ${id}`, estado: 1, telefono: '',
  cantidadBultos: 1, montoTotal: 1, ...punto(metros), ...o,
})
// p1 at 0 m, p2 at 5 km.
const hoja = (o = {}) => ({ id: 'h1', estado: 2, detalles: [entrega('p1', 1, 0), entrega('p2', 2, 5000)], ...o }) as unknown as ActiveHojaRuta
const guardada = () => useHojaRutaGuardada.getState().hoja!
const acercarse = (metros: number) => avisarSiLlego(U, 'h1', [leer(metros)])
const mostrados = () => notis.scheduleNotificationAsync.mock.calls.map(([n]) => n)
const tocar = (actionIdentifier: string, data = mostrados().at(-1)!.content.data) =>
  ({ actionIdentifier, notification: { request: { identifier: 'llegada-a-parada', content: { data } } } }) as unknown as Notifications.NotificationResponse
const llegadas = () => leerCola(U).filter((x) => x.tipo === 'llegada')
const resolver = (paradaId: string) => encolarAccion(U, {
  tipo: 'entrega', clave: `e-${paradaId}`, hojaDeRutaId: 'h1', paradaId, clienteNombre: 'A', cuerpo: { claveIdempotencia: `e-${paradaId}` }, cobrado: 0, conDevolucion: false,
} as DatosAccion)

beforeEach(() => {
  oyente ??= notis.addNotificationResponseReceivedListener.mock.calls[0]?.[0] as never
  useAuthStore.setState({ user: { id: U }, isAuthenticated: true } as never)
  for (const x of leerCola(U)) quitarDeCola(U, x.clave)
  useParadasPospuestas.getState().olvidarTodo()
  useParadaPedida.getState().olvidar()
  storage.remove('aviso-llegada')
  useHojaRutaGuardada.getState().guardar(hoja())
  jest.clearAllMocks()
})

describe('the notice near the next stop', () => {
  it('says the address, the client and the place in the route, with sound and the two buttons', async () => {
    await acercarse(100)
    expect(mostrados()).toEqual([expect.objectContaining({
      content: expect.objectContaining({ title: '¿Llegaste a Calle p1?', body: 'Cliente p1 · Parada 1 de 2', sound: 'default' }),
      trigger: Platform.OS === 'android' ? { channelId: CANAL_LLEGADA } : null,
    })])
    const [categoria, botones] = notis.setNotificationCategoryAsync.mock.calls[0]
    expect(mostrados()[0].content.categoryIdentifier).toBe(categoria)
    expect(botones.map((b) => [b.buttonTitle, b.options?.opensAppToForeground])).toEqual([['¡Llegué!', true], ['Todavía no', false]])
    expect(llegadas()).toEqual([])
  })

  it('on Android it has its own high importance channel, with the content hidden on a locked phone', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android')
    await acercarse(100)
    expect(notis.setNotificationChannelAsync).toHaveBeenCalledWith(CANAL_LLEGADA, expect.objectContaining({ importance: 4, sound: 'default', lockscreenVisibility: 2 }))
    expect(mostrados()[0].trigger).toEqual({ channelId: CANAL_LLEGADA })
    os.restore()
  })

  it('one per approach: staying there or a jitter does not repeat it, and coming back does', async () => {
    for (const m of [100, 160, 90, 250, 10]) await acercarse(m)
    expect(mostrados()).toHaveLength(1)
    await acercarse(900)
    await acercarse(50)
    expect(mostrados()).toHaveLength(2)
  })

  it('driving away without answering takes it off the phone', async () => {
    await acercarse(100)
    expect(notis.dismissNotificationAsync).not.toHaveBeenCalled()
    await acercarse(900)
    expect(notis.dismissNotificationAsync).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['marked', () => marcarLlegada(U, guardada(), 'p1')],
    ['resolved', () => resolver('p1')],
    ['postponed', () => useParadasPospuestas.getState().posponer('h1', 'p1', 1)],
    ['on a finished trip', () => useHojaRutaGuardada.getState().guardar(hoja({ estado: 3 }))],
  ])('a stop %s is not asked, and its pending notice goes away', async (_n, pasa) => {
    await acercarse(100)
    pasa()
    expect(notis.dismissNotificationAsync).toHaveBeenCalledTimes(1)
    jest.clearAllMocks()
    storage.remove('aviso-llegada')
    await acercarse(100)
    expect(mostrados()).toEqual([])
  })

  it('logging out or leaving the trip takes it off the phone', async () => {
    await acercarse(100)
    useAuthStore.setState({ user: null, isAuthenticated: false } as never)
    expect(notis.dismissNotificationAsync).toHaveBeenCalledTimes(1)
  })

  it('marked while it was being shown, it is closed at once', async () => {
    notis.scheduleNotificationAsync.mockImplementationOnce(async () => { marcarLlegada(U, guardada(), 'p1'); return 'x' })
    await acercarse(100)
    expect(notis.dismissNotificationAsync.mock.invocationCallOrder.at(-1)).toBeGreaterThan(notis.scheduleNotificationAsync.mock.invocationCallOrder[0])
    expect(notis.dismissNotificationAsync).toHaveBeenCalledTimes(2)
  })

  it('if the phone could not show it, the next reading tries again', async () => {
    notis.scheduleNotificationAsync.mockRejectedValueOnce(new Error('nativo'))
    await acercarse(100)
    await acercarse(90)
    expect(mostrados()).toHaveLength(2)
  })

  it('"Deshacer" and "Volver más tarde" at the door do not bring the question back until he leaves', async () => {
    marcarLlegada(U, guardada(), 'p1')
    deshacerLlegada(U, guardada(), 'p1')
    await acercarse(20)
    expect(mostrados()).toEqual([])

    useHojaRutaGuardada.getState().guardar(hoja({ detalles: [entrega('p1', 1, 0)] }))
    storage.remove('aviso-llegada')
    callarAvisoDeLlegada(U, guardada(), 'p1')
    useParadasPospuestas.getState().posponer('h1', 'p1', 1)
    await acercarse(20)
    expect(mostrados()).toEqual([])
    await acercarse(900)
    await acercarse(20)
    expect(mostrados()).toHaveLength(1)
  })

  it('a collection without shared numbering is counted after the deliveries', async () => {
    const cobro = { id: 'c1', clienteId: 'x', clienteNombre: 'Nora', direccion: 'Luro 1', estado: 1, ...punto(0) }
    useHojaRutaGuardada.getState().guardar(hoja({ detalles: [entrega('p1', 1, 0, { estado: 2 })], paradasCobro: [cobro] }))
    await acercarse(10)
    expect(mostrados()[0].content).toMatchObject({ title: '¿Llegaste a Luro 1?', body: 'Nora · Parada 2 de 2' })
  })
})

describe('what the driver answers', () => {
  it('"¡Llegué!" marks every order of the visit at the time of the tap and asks to open that stop, once', async () => {
    const mismo = { clienteId: 'c', clienteNombre: 'Abel', direccion: 'Calle 1' }
    useHojaRutaGuardada.getState().guardar(hoja({ detalles: [entrega('p1', 1, 0, mismo), entrega('p2', 2, 0, mismo), entrega('p3', 3, 5000)] }))
    await acercarse(100)
    const toque = tocar(ACCION_LLEGUE)
    const antes = Date.now()
    expect(atenderAvisoDeLlegada(toque)).toBe(true)
    expect(llegadas()).toHaveLength(1)
    const { cuerpo } = llegadas()[0] as unknown as { cuerpo: { paradaIds: string[]; llegoEn: string } }
    expect(cuerpo.paradaIds).toEqual(['p1', 'p2'])
    expect(Date.parse(cuerpo.llegoEn)).toBeGreaterThanOrEqual(antes)
    expect(useParadaPedida.getState().pedida).toEqual({ hojaId: 'h1', paradaId: 'p1' })
    expect(notis.dismissNotificationAsync).toHaveBeenCalled()
    expect(atenderAvisoDeLlegada(toque)).toBe(false)
    expect(llegadas()).toHaveLength(1)
  })

  it('"Todavía no" only closes it, also with no screen mounted', async () => {
    await acercarse(100)
    oyente ??= notis.addNotificationResponseReceivedListener.mock.calls[0]?.[0] as never
    oyente!(tocar(ACCION_TODAVIA_NO) as never)
    expect(notis.dismissNotificationAsync).toHaveBeenCalledTimes(1)
    expect(llegadas()).toEqual([])
    expect(useParadaPedida.getState().pedida).toBeNull()
    await acercarse(50)
    expect(mostrados()).toHaveLength(1)
  })

  it('touching the text opens the stop without marking it', async () => {
    await acercarse(100)
    expect(atenderAvisoDeLlegada(tocar('expo.modules.notifications.actions.DEFAULT'))).toBe(true)
    expect(llegadas()).toEqual([])
    expect(useParadaPedida.getState().pedida).not.toBeNull()
  })

  it('a notice of another driver or of a trip that is over marks nothing', async () => {
    await acercarse(100)
    const toque = tocar(ACCION_LLEGUE)
    useAuthStore.setState({ user: { id: 'otro' } } as never)
    expect(atenderAvisoDeLlegada(toque)).toBe(false)
    useAuthStore.setState({ user: { id: U } } as never)
    useHojaRutaGuardada.getState().borrar()
    expect(atenderAvisoDeLlegada(toque)).toBe(true)
    expect(leerCola(U)).toEqual([])
    expect(useParadaPedida.getState().pedida).toBeNull()
  })
})
