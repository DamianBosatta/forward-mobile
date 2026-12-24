import type * as Location from 'expo-location'
import {
  dejarCorrer, instalarRed, pedidosPorFetch, pedidosPorXhr, seguir, type PedidoFalso, type RespuestaFalsa,
} from '@/core/api/__testing__/pantallaApagada'

/*
 * Android arranca solo el JS para entregar una lectura: `index.js` define la tarea y ninguna pantalla se monta, así que
 * nadie configura el cliente de la API. Cada test es un proceso nuevo (registro de módulos vacío) sobre el mismo disco, con
 * el cliente, la sesión y las colas de verdad. La app figura en primer plano a propósito: el transporte sin relojes no
 * puede depender de que Android ya la dé por apagada.
 */
const mockDisco = new Map<string, Map<string, string>>()
const mockKeystore = { roto: false }
jest.mock('react-native-mmkv', () => ({
  existsMMKV: () => true,
  createMMKV: ({ id }: { id: string }) => {
    if (!mockDisco.has(id)) mockDisco.set(id, new Map())
    const archivo = mockDisco.get(id)!
    return {
      set: (k: string, v: string) => { archivo.set(k, v) },
      getString: (k: string) => archivo.get(k),
      remove: (k: string) => archivo.delete(k),
      clearAll: () => archivo.clear(),
      getAllKeys: () => [...archivo.keys()],
    }
  },
}))
jest.mock('expo-secure-store', () => ({
  getItem: () => {
    if (mockKeystore.roto) throw new Error('Keystore ilegible')
    return 'clave-de-prueba'
  },
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
  deleteItemAsync: jest.fn(async () => {}),
}))
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3, High: 4 },
  getProviderStatusAsync: jest.fn(async () => ({ networkAvailable: true })),
  startLocationUpdatesAsync: jest.fn(async () => {}),
  stopLocationUpdatesAsync: jest.fn(async () => {}),
  hasStartedLocationUpdatesAsync: jest.fn(async () => true),
  hasServicesEnabledAsync: jest.fn(async () => true),
}))
const mockAvisos = { mostrar: jest.fn(async (_n: { content: { title: string } }) => 'x') }
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  AndroidNotificationVisibility: { PRIVATE: 2 },
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  dismissNotificationAsync: jest.fn(async () => {}),
  scheduleNotificationAsync: (n: never) => mockAvisos.mostrar(n),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}))
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }))

const U = 'u1'
const VIAJE = 'v1'
const JORNADA = 'j1'
const CLAVE_SESION = 'forward-auth-secure-v2'
const MINUTO = 60_000
const inicio = Date.now() - 60 * MINUTO

const disco = () => {
  if (!mockDisco.has('forward-app-storage')) mockDisco.set('forward-app-storage', new Map())
  return mockDisco.get('forward-app-storage')!
}
const sesionGuardada = () => (JSON.parse(disco().get(CLAVE_SESION) ?? 'null') as { state: Record<string, unknown> } | null)?.state
const guardarSesion = (tokens: { accessToken: string | null; refreshToken: string | null }) =>
  disco().set(CLAVE_SESION, JSON.stringify({
    state: { ...tokens, isAuthenticated: true, user: { id: U, username: 'ana', roles: [], permissions: [] }, permisoDeOrigen: 'p-1' }, version: 0,
  }))
const guardarViaje = () => disco().set('gps-viaje:activo', JSON.stringify({ hojaDeRutaId: VIAJE, usuarioId: U }))
const guardarJornada = () => disco().set(`jornada:${U}`, JSON.stringify({
  requiere: true, pendientes: [],
  jornada: { id: JORNADA, iniciadaEn: new Date(inicio).toISOString(), cierreAutomaticoEl: new Date(inicio + 12 * 60 * MINUTO).toISOString(), conUbicacion: true },
}))

/** El servidor rota de verdad: el token de acceso vigente es uno solo y cada refresh token sirve una vez. */
let vigente: string
let refreshVigente: string
let alRenovar: () => RespuestaFalsa | undefined
let refrescos: string[]
const servidor = ({ url, cuerpo, encabezados }: PedidoFalso): RespuestaFalsa => {
  if (url.endsWith('/connect/token')) {
    const enviado = new URLSearchParams(cuerpo as string).get('refresh_token')!
    refrescos.push(enviado)
    const falla = alRenovar()
    if (falla !== undefined) return falla
    if (enviado !== refreshVigente) return { status: 400, cuerpo: { error: 'invalid_grant' } }
    vigente = `a${refrescos.length + 1}`
    refreshVigente = `r${refrescos.length + 1}`
    return { status: 200, cuerpo: { access_token: vigente, refresh_token: refreshVigente } }
  }
  if (encabezados.authorization !== `Bearer ${vigente}`) return { status: 401 }
  return { status: 200, cuerpo: { succeeded: true, data: { recibidas: 1, descartadas: 0, jornadaAbierta: true, enVivoHasta: null } } }
}

type Tarea = (b: { data?: { locations: Location.LocationObject[] }; error: null }) => Promise<void>
let tarea: Tarea | undefined
/** Un proceso nuevo: se carga lo mismo que `index.js` antes de las pantallas. */
const arrancar = (antes?: () => void) => {
  jest.resetModules()
  antes?.()
  require('@/features/logistica/gps/registroGps')
  const { defineTask } = require('expo-task-manager') as { defineTask: jest.Mock }
  tarea = defineTask.mock.calls.find(([nombre]) => nombre === 'forward-gps-viaje')?.[1] as Tarea | undefined
}
const estadoDeSesion = () => (require('@/features/auth/store/auth.store') as typeof import('@/features/auth/store/auth.store')).useAuthStore.getState()

/** Una lectura a los `minutos` del inicio de la jornada. */
const llega = async (minutos: number) => {
  const evento = seguir(tarea!({
    data: { locations: [{ timestamp: inicio + minutos * MINUTO, coords: { latitude: -34.1, longitude: -58.6, accuracy: 10, speed: 0 } } as Location.LocationObject] },
    error: null,
  }))
  await dejarCorrer()
  expect(evento.fin).toBe('bien')
}

const DEL_VIAJE = `/hojas-ruta/${VIAJE}/posiciones`
const DE_LA_JORNADA = `/${JORNADA}/posiciones`
/** Los envíos de posiciones que el servidor aceptó, con su token. */
const aceptados = (ruta: string) => pedidosPorXhr
  .filter((p) => p.url.endsWith(ruta) && p.url.includes('/posiciones'))
  .map((p) => p.encabezados.authorization)
const enCola = (prefijo: string) => {
  const clave = [...disco().keys()].find((k) => k.startsWith(prefijo))
  return clave ? (JSON.parse(disco().get(clave)!) as unknown[]).length : 0
}

const store = () => (require('@/features/auth/store/auth.store') as typeof import('@/features/auth/store/auth.store')).useAuthStore
/** Otra persona entra en el mismo teléfono, con la app abierta. */
const entraOtraPersona = () => store().setState({
  user: { id: 'u2', username: 'beto', roles: [], permissions: [] } as never, accessToken: 'b1', refreshToken: 's1', isAuthenticated: true,
})

// The first load compiles every module and takes seconds: it does not count against the first test.
beforeAll(() => { arrancar() }, 60_000)

beforeEach(() => {
  mockDisco.clear()
  mockKeystore.roto = false
  vigente = 'a1'
  refreshVigente = 'r1'
  refrescos = []
  alRenovar = () => undefined
  instalarRed(servidor)
})

describe('S3: la lectura llega con la app cerrada y la sesión guardada', () => {
  it('el punto de la jornada y la posición del viaje salen con el token guardado, sin fetch', async () => {
    guardarSesion({ accessToken: 'a1', refreshToken: 'r1' })
    guardarViaje()
    guardarJornada()
    arrancar()
    await llega(10)
    expect(aceptados(DEL_VIAJE)).toEqual(['Bearer a1'])
    expect(aceptados(DE_LA_JORNADA)).toEqual(['Bearer a1'])
    expect([enCola('posiciones-viaje'), enCola('puntos-jornada')]).toEqual([0, 0])
    expect(refrescos).toEqual([])
    expect(pedidosPorFetch).toEqual([])
  })

  it('con el token vencido lo renueva, guarda el par nuevo y las dos colas salen; ningún refresh token sale dos veces', async () => {
    vigente = 'otro'
    guardarSesion({ accessToken: 'a-vencido', refreshToken: 'r1' })
    guardarViaje()
    guardarJornada()
    arrancar()
    await llega(10)
    expect([enCola('posiciones-viaje'), enCola('puntos-jornada')]).toEqual([0, 0])
    expect(refrescos[0]).toBe('r1')
    expect(new Set(refrescos).size).toBe(refrescos.length)
    expect(sesionGuardada()).toMatchObject({ accessToken: vigente, refreshToken: refreshVigente, isAuthenticated: true, permisoDeOrigen: 'p-1' })
    // S3.6: la app figura en primer plano y ni la renovación ni el envío usan fetch.
    expect(pedidosPorFetch).toEqual([])
  })

  it('viaje y jornada reciben 401 a la vez: el par nuevo ya está en el disco cuando sale cada reintento', async () => {
    vigente = 'otro'
    guardarSesion({ accessToken: 'a-vencido', refreshToken: 'r1' })
    guardarViaje()
    guardarJornada()
    const reintentos: { url: string; enviado: string; enDisco: string }[] = []
    instalarRed((p) => {
      const enviado = p.encabezados.authorization
      if (!p.url.endsWith('/connect/token') && enviado !== 'Bearer a-vencido') {
        reintentos.push({ url: p.url, enviado, enDisco: `Bearer ${String(sesionGuardada()?.accessToken)}` })
      }
      return servidor(p)
    })
    arrancar()
    await llega(10)
    for (const ruta of [DEL_VIAJE, DE_LA_JORNADA]) expect(reintentos.some((r) => r.url.endsWith(ruta))).toBe(true)
    for (const r of reintentos) expect(r.enviado).toBe(r.enDisco)
  })
})

describe('aviso de llegada con la app cerrada', () => {
  /** `llega` reads at (-34.1, -58.6): the first stop is right there. */
  const guardarHoja = () => disco().set('forward-hoja-ruta-guardada', JSON.stringify({
    version: 1,
    state: { guardadaEl: null, hoja: { id: VIAJE, estado: 2, detalles: [{ id: 'p1', orden: 1, estado: 1, clienteId: 'c', clienteNombre: 'Abel', direccion: 'Luro 1', latitud: -34.1, longitud: -58.6 }] } },
  }))
  beforeEach(() => { mockAvisos.mostrar.mockClear() })

  it('avisa una sola vez aunque cada lectura arranque la app de nuevo, y la posición del viaje sale igual', async () => {
    guardarSesion({ accessToken: 'a1', refreshToken: 'r1' })
    guardarViaje()
    guardarHoja()
    arrancar()
    await llega(10)
    arrancar()
    await llega(11)
    expect(mockAvisos.mostrar.mock.calls.map(([n]) => n.content.title)).toEqual(['¿Llegaste a Luro 1?'])
    // The second start does not take the first one's notice down.
    expect((require('expo-notifications') as { dismissNotificationAsync: jest.Mock }).dismissNotificationAsync).not.toHaveBeenCalled()
    expect(aceptados(DEL_VIAJE)).toHaveLength(2)
  })

  it('si el aviso falla, las posiciones del viaje y de la jornada salen igual', async () => {
    mockAvisos.mostrar.mockRejectedValueOnce(new Error('nativo'))
    guardarSesion({ accessToken: 'a1', refreshToken: 'r1' })
    guardarViaje()
    guardarJornada()
    guardarHoja()
    arrancar()
    await llega(10)
    expect([aceptados(DEL_VIAJE).length, aceptados(DE_LA_JORNADA).length]).toEqual([1, 1])
  })

  it('con la jornada de un vendedor y sin viaje no avisa nada', async () => {
    guardarSesion({ accessToken: 'a1', refreshToken: 'r1' })
    guardarJornada()
    guardarHoja()
    arrancar()
    await llega(10)
    expect(mockAvisos.mostrar).not.toHaveBeenCalled()
    expect(aceptados(DE_LA_JORNADA)).toHaveLength(1)
  })
})

describe('S3.2: sin sesión guardada o con el almacén ilegible', () => {
  it('sin sesión no manda nada y no borra nada de lo guardado', async () => {
    guardarViaje()
    guardarJornada()
    disco().set(`posiciones-viaje:${U}`, '[]')
    const antes = new Map(disco())
    arrancar()
    await llega(10)
    expect([...pedidosPorXhr, ...pedidosPorFetch]).toEqual([])
    for (const [clave, valor] of antes) expect([clave, disco().get(clave)]).toEqual([clave, valor])
  })

  it('con el almacén ilegible no manda nada, no toca el archivo y no cierra la sesión', async () => {
    guardarSesion({ accessToken: 'a1', refreshToken: 'r1' })
    guardarViaje()
    guardarJornada()
    const antes = new Map(disco())
    mockKeystore.roto = true
    arrancar()
    await llega(10)
    expect([...pedidosPorXhr, ...pedidosPorFetch]).toEqual([])
    expect(disco()).toEqual(antes)
  })

  it('si el almacén se vuelve legible en el mismo proceso, sigue sin mandar ni tocar nada; el proceso siguiente manda con la sesión guardada', async () => {
    guardarSesion({ accessToken: 'a1', refreshToken: 'r1' })
    guardarViaje()
    guardarJornada()
    const antes = new Map(disco())
    mockKeystore.roto = true
    arrancar()
    await llega(10)
    mockKeystore.roto = false
    await llega(16)
    expect([...pedidosPorXhr, ...pedidosPorFetch]).toEqual([])
    expect(disco()).toEqual(antes)
    arrancar()
    await llega(22)
    expect(aceptados(DEL_VIAJE)).toEqual(['Bearer a1'])
    expect(aceptados(DE_LA_JORNADA)).toEqual(['Bearer a1'])
  })
})

describe('cambia la persona', () => {
  it('queda un viaje guardado sin nadie en sesión y entra otra persona: el viaje se suelta y nada sale con su token', async () => {
    guardarViaje()
    arrancar()
    await llega(10)
    expect(disco().has('gps-viaje:activo')).toBe(true)
    entraOtraPersona()
    await llega(16)
    expect(disco().has('gps-viaje:activo')).toBe(false)
    expect([...pedidosPorXhr, ...pedidosPorFetch]).toEqual([])
  })

  it('entre el 401 y el reintento: el punto queda en la cola de quien lo registró y no sale con el token de la otra persona', async () => {
    vigente = 'otro'
    guardarSesion({ accessToken: 'a-vencido', refreshToken: 'r1' })
    guardarViaje()
    arrancar()
    alRenovar = () => {
      store().getState().logout()
      entraOtraPersona()
      return { status: 200, cuerpo: { access_token: 'a9', refresh_token: 'r9' } }
    }
    await llega(10)
    expect(refrescos).toEqual(['r1'])
    expect(pedidosPorXhr.filter((p) => p.url.endsWith(DEL_VIAJE)).map((p) => p.encabezados.authorization)).toEqual(['Bearer a-vencido'])
    expect(enCola(`posiciones-viaje:${U}`)).toBe(1)
    expect(estadoDeSesion()).toMatchObject({ user: { id: 'u2' }, accessToken: 'b1', refreshToken: 's1' })
    expect(sesionGuardada()).toMatchObject({ user: { id: 'u2' }, accessToken: 'b1', refreshToken: 's1' })
  })
})

describe('S3.3: la renovación falla sin pantallas', () => {
  beforeEach(() => {
    vigente = 'otro'
    guardarSesion({ accessToken: 'a-vencido', refreshToken: 'r1' })
    guardarViaje()
    guardarJornada()
  })
  const sesionIntacta = () => {
    expect(estadoDeSesion()).toMatchObject({ isAuthenticated: true, accessToken: 'a-vencido', refreshToken: 'r1', user: { id: U } })
    expect(sesionGuardada()).toMatchObject({ isAuthenticated: true, accessToken: 'a-vencido', refreshToken: 'r1', permisoDeOrigen: 'p-1' })
    expect(disco().get('gps-viaje:activo')).toBeDefined()
  }

  it('un rechazo definitivo no cierra la sesión, los puntos quedan y ese refresh token no se vuelve a mandar', async () => {
    refreshVigente = 'ya-rotado'
    arrancar()
    await llega(10)
    await llega(16)
    await llega(22)
    expect(refrescos).toEqual(['r1'])
    expect([enCola('posiciones-viaje'), enCola('puntos-jornada')]).toEqual([3, 3])
    sesionIntacta()
  })

  it.each<[string, RespuestaFalsa]>([
    ['sin red', 'sinRed'], ['un 500', { status: 500 }], ['un 503', { status: 503 }], ['un 408', { status: 408 }], ['un 429', { status: 429 }],
  ])('%s no cierra la sesión: la lectura siguiente vuelve a probar y sale todo', async (_, falla) => {
    alRenovar = () => falla
    arrancar()
    await llega(10)
    expect([enCola('posiciones-viaje'), enCola('puntos-jornada')]).toEqual([1, 1])
    sesionIntacta()
    alRenovar = () => undefined
    await llega(16)
    expect([enCola('posiciones-viaje'), enCola('puntos-jornada')]).toEqual([0, 0])
    expect(estadoDeSesion().accessToken).toBe(vigente)
  })

  // Only `invalid_grant` says the refresh token is dead. A proxy or a WAF can answer any other 4xx once.
  it.each<[string, RespuestaFalsa]>([
    ['un 403 de un proxy', { status: 403, cuerpo: '<html>portal</html>' }], ['un 404 vacío', { status: 404 }], ['un 401 vacío', { status: 401 }],
    ['un 400 que no es invalid_grant', { status: 400, cuerpo: { error: 'invalid_request' } }],
  ])('%s no da por muerto el refresh token: la lectura siguiente, en el mismo proceso, vuelve a probar y sale todo', async (_, falla) => {
    alRenovar = () => falla
    arrancar()
    await llega(10)
    expect([enCola('posiciones-viaje'), enCola('puntos-jornada')]).toEqual([1, 1])
    sesionIntacta()
    alRenovar = () => undefined
    await llega(16)
    expect([enCola('posiciones-viaje'), enCola('puntos-jornada')]).toEqual([0, 0])
    expect(sesionGuardada()).toMatchObject({ isAuthenticated: true, accessToken: vigente, refreshToken: refreshVigente })
  })
})

describe('S3.4: la dirección del servidor guardada', () => {
  it('se carga antes del primer envío', async () => {
    guardarSesion({ accessToken: 'a1', refreshToken: 'r1' })
    guardarViaje()
    guardarJornada()
    arrancar(() => {
      const plano = require('@react-native-async-storage/async-storage') as { default?: { getItem: jest.Mock }; getItem: jest.Mock }
      ;(plano.default ?? plano).getItem.mockImplementation(async (k: string) => (k === 'forward_api_url' ? 'http://otro.test' : null))
    })
    await llega(10)
    expect(pedidosPorXhr.length).toBeGreaterThan(0)
    for (const p of pedidosPorXhr) expect(p.url).toMatch(/^http:\/\/otro\.test\//)
  })

  it('en una compilación de producción no la espera ni toca lo guardado', async () => {
    guardarSesion({ accessToken: 'a1', refreshToken: 'r1' })
    guardarViaje()
    let plano: { getItem: jest.Mock; removeItem: jest.Mock } | undefined
    const global_ = globalThis as unknown as { __DEV__: boolean }
    global_.__DEV__ = false
    try {
      arrancar(() => {
        const modulo = require('@react-native-async-storage/async-storage') as { default?: typeof plano } & NonNullable<typeof plano>
        plano = modulo.default ?? modulo
        plano.getItem.mockImplementation(() => new Promise(() => {}))
        plano.removeItem.mockImplementation(() => new Promise(() => {}))
      })
      await llega(10)
    } finally {
      global_.__DEV__ = true
    }
    expect(aceptados(DEL_VIAJE)).toEqual(['Bearer a1'])
    expect(plano!.removeItem).not.toHaveBeenCalledWith('forward_api_url')
  })
})

describe('S3.5: configurar el cliente falla', () => {
  afterEach(() => { jest.dontMock('@/features/auth/lib/clienteDeLaSesion') })

  it('la tarea queda definida igual y la lectura se guarda', async () => {
    guardarSesion({ accessToken: 'a1', refreshToken: 'r1' })
    guardarViaje()
    guardarJornada()
    arrancar(() => { jest.doMock('@/features/auth/lib/clienteDeLaSesion', () => { throw new Error('no carga') }) })
    expect(tarea).toEqual(expect.any(Function))
    await llega(10)
    expect([enCola('posiciones-viaje'), enCola('puntos-jornada')]).toEqual([1, 1])
    expect(estadoDeSesion().isAuthenticated).toBe(true)
  })
})
