import * as Location from 'expo-location'
import { ApiError } from '@/core/api/client'
import { logger } from '@/core/utils/logger'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { cerrarJornada, descartarResumen, iniciarJornada, marcarCierreVisto, refrescarJornada, revisarRegistro } from '../lib/acciones'
import { colaPuntos } from '../lib/colaPuntos'
import { cambiarJornada, leerJornada } from '../lib/estadoJornada'
import { exigirJornada, faltaJornada } from '../lib/exigirJornada'
import { olvidarSinPermiso, sincronizarJornada } from '../lib/sincronizar'
import { useUiJornada } from '../lib/uiJornada'

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  startLocationUpdatesAsync: jest.fn(async () => {}),
  stopLocationUpdatesAsync: jest.fn(async () => {}),
  hasStartedLocationUpdatesAsync: jest.fn(async () => false),
  hasServicesEnabledAsync: jest.fn(async () => true),
}))
jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: jest.fn(async () => ({})),
  scheduleNotificationAsync: jest.fn(async () => 'x'),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}))
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }))
let mockN = 0
jest.mock('expo-crypto', () => ({ ...jest.requireActual('expo-crypto'), randomUUID: () => `tel-${++mockN}` }))
const mockPedido = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: {
    get: (u: string) => mockPedido('GET', u),
    post: (u: string, b?: unknown) => mockPedido('POST', u, b),
    put: (u: string, b?: unknown) => mockPedido('PUT', u, b),
  },
}))

const loc = Location as jest.Mocked<typeof Location>
const U = 'vendedor-1'
// Lunes 21/12/2026 08:04 en Argentina.
const LAS_0804 = Date.parse('2026-12-21T11:04:00Z')
const CIERRE = '2026-12-22T00:00:00.000Z'
const permiso = (granted: boolean) => ({ granted, canAskAgain: true }) as never
const sinRed = () => new TypeError('Network request failed')
const resumen = { cantidadVentas: 6, totalVentas: 100, cantidadCobros: 4, totalCobros: 50 }
const propia = (extra: object = {}) => ({
  id: 'tel-1', iniciadaEn: new Date(LAS_0804).toISOString(), cerradaEn: null, cierreAutomaticoEl: CIERRE, cerradaSola: false, conUbicacion: true, resumen, ...extra,
})
const actual = (extra: object = {}) => ({
  requiereJornada: true, jornada: null, cierreAutomaticoPendiente: null, horaRecordatorio: '20:30',
  segundosEntrePuntos: 300, segundosEntreConsultasEnVivo: 60, segundosEntrePuntosEnVivo: 15, ...extra,
})
/** `respuestas`: por "MÉTODO sufijo"; un Error se tira. */
const servidor = (respuestas: Record<string, unknown>) => mockPedido.mockImplementation(async (metodo: string, url: string) => {
  const clave = Object.keys(respuestas).find((k) => { const [m, s] = k.split(' '); return m === metodo && url.endsWith(s) })
  if (!clave) throw new Error(`sin respuesta para ${metodo} ${url}`)
  const r = respuestas[clave]
  if (r instanceof Error) throw r
  return r
})
const hechos = () => mockPedido.mock.calls.map(([m, u]) => `${m} ${String(u).replace('/api/v1/Jornadas', '')}`)
const punto = (jornadaId: string, minuto: number) => ({
  jornadaId, latitud: -34.5, longitud: -58.5, registradaEn: new Date(LAS_0804 + minuto * 60_000).toISOString(),
})
const entra = (id: string) => useAuthStore.setState({ user: { id }, isAuthenticated: true } as never)

beforeEach(() => {
  jest.useFakeTimers({ now: LAS_0804 })
  useAuthStore.setState({ user: null, isAuthenticated: false } as never)
  entra(U)
  mockN = 0
  mockPedido.mockReset()
  olvidarSinPermiso()
  useUiJornada.getState().limpiar()
  loc.getForegroundPermissionsAsync.mockResolvedValue(permiso(true))
  loc.requestForegroundPermissionsAsync.mockResolvedValue(permiso(true))
  for (const u of [U, 'otra']) {
    cambiarJornada(u, () => ({ ...leerJornada(undefined) }))
    for (const p of colaPuntos.leer(u)) colaPuntos.quitar(u, [p])
  }
})
afterEach(() => jest.useRealTimers())

const conJornadaRequerida = async () => {
  servidor({ 'GET /actual': actual() })
  await refrescarJornada(U)
  mockPedido.mockReset()
}

describe('quién necesita jornada (D2)', () => {
  it('lo decide el servidor: con requiereJornada falta iniciarla; sin ella, no', async () => {
    await conJornadaRequerida()
    expect(faltaJornada()).toBe(true)
    servidor({ 'GET /actual': actual({ requiereJornada: false }) })
    await refrescarJornada(U)
    expect(faltaJornada()).toBe(false)
  })

  it.each([['sin señal', sinRed()], ['404: el servidor todavía no la tiene', new ApiError(404, 'no')], ['500', new ApiError(500, 'no')]])(
    'si no se puede leer (%s) y nunca se supo nada, deja trabajar', async (_n, error) => {
      servidor({ 'GET /actual': error })
      await refrescarJornada(U)
      expect(faltaJornada()).toBe(false)
      expect(exigirJornada()).toBe(true)
    })

  it.each([['sin señal', sinRed()], ['404', new ApiError(404, 'no')]])('si no se puede leer (%s), vale lo último que se supo', async (_n, error) => {
    await conJornadaRequerida()
    servidor({ 'GET /actual': error })
    await refrescarJornada(U)
    expect(faltaJornada()).toBe(true)
  })

  it('403: no usa jornada. Sin bloqueo, sin jornada, sin error y sin volver a preguntar', async () => {
    await conJornadaRequerida()
    const avisos = [jest.spyOn(logger, 'warn'), jest.spyOn(logger, 'error')]
    servidor({ 'GET /actual': new ApiError(403, 'no') })
    await expect(refrescarJornada(U)).resolves.toBe('alDia')
    expect(faltaJornada()).toBe(false)
    expect(leerJornada(U)).toMatchObject({ requiere: false, jornada: null, avisoCierre: null })
    await refrescarJornada(U)
    await refrescarJornada(U)
    expect(mockPedido).toHaveBeenCalledTimes(1)
    for (const a of avisos) expect(a).not.toHaveBeenCalled()
  })

  it('después de un 403, volver a entrar pregunta otra vez (le pudieron dar el permiso)', async () => {
    servidor({ 'GET /actual': new ApiError(403, 'no') })
    await refrescarJornada(U)
    useAuthStore.setState({ user: null, isAuthenticated: false } as never)
    entra(U)
    servidor({ 'GET /actual': actual() })
    await refrescarJornada(U)
    expect(faltaJornada()).toBe(true)
  })
})

describe('solo pregunta quien puede tener jornada: ver o crear ventas o cobros', () => {
  const conPermisos = (permissions: object[] | undefined) =>
    useAuthStore.setState({ user: { id: U, permissions }, isAuthenticated: true } as never)
  const DE_CHOFER = [{ module: 'MOD_LOGISTICA', canRead: true, canUpdate: true }, { module: 'MOD_VENTAS', canUpdate: true }]

  it('el chofer no la pide, y no queda frenado por lo que se supo antes', async () => {
    await conJornadaRequerida()
    conPermisos(DE_CHOFER)
    servidor({ 'GET /actual': new ApiError(403, 'no') })
    await expect(refrescarJornada(U)).resolves.toBe('alDia')
    expect(mockPedido).not.toHaveBeenCalled()
    expect(faltaJornada()).toBe(false)
  })

  it.each([['MOD_VENTAS', 'canRead'], ['MOD_VENTAS', 'canCreate'], ['MOD_PAGOS', 'canRead'], ['MOD_PAGOS', 'canCreate']])(
    'con %s %s la sigue pidiendo', async (module, accion) => {
      conPermisos([{ module, [accion]: true }])
      servidor({ 'GET /actual': actual() })
      await refrescarJornada(U)
      expect(hechos()).toEqual(['GET /actual'])
      expect(faltaJornada()).toBe(true)
    })

  it('mientras no se conocen los permisos pregunta como siempre y no pierde la jornada ni los puntos', async () => {
    conPermisos([{ module: 'MOD_VENTAS', canCreate: true }])
    servidor({ 'POST ': sinRed(), 'GET ': sinRed() })
    await iniciarJornada(U)
    colaPuntos.encolar(U, [punto('tel-1', 5)])
    conPermisos(undefined)
    await refrescarJornada(U)
    expect(leerJornada(U).jornada?.id).toBe('tel-1')
    expect(colaPuntos.leer(U)).toHaveLength(1)
    mockPedido.mockReset()
    servidor({
      'POST /Jornadas': propia(), 'POST /posiciones': { recibidas: 1, descartadas: 0, jornadaAbierta: true, enVivoHasta: null },
      'GET /actual': actual({ jornada: propia() }),
    })
    await expect(refrescarJornada(U)).resolves.toBe('alDia')
    expect(hechos()).toEqual(['POST ', 'POST /tel-1/posiciones', 'GET /actual'])
    expect(colaPuntos.leer(U)).toEqual([])
  })

  it('a quien le sacaron el permiso igual se le manda lo que ya había registrado', async () => {
    conPermisos([{ module: 'MOD_VENTAS', canCreate: true }])
    servidor({ 'POST ': sinRed(), 'GET ': sinRed() })
    await iniciarJornada(U)
    colaPuntos.encolar(U, [punto('tel-1', 5)])
    conPermisos(DE_CHOFER)
    mockPedido.mockReset()
    servidor({ 'POST /Jornadas': propia(), 'POST /posiciones': { recibidas: 1, descartadas: 0, jornadaAbierta: true, enVivoHasta: null } })
    await refrescarJornada(U)
    expect(hechos()).toEqual(['POST ', 'POST /tel-1/posiciones'])
  })
})

describe('iniciar y cerrar (S1, D4)', () => {
  it('sin señal abre y cierra en el teléfono, y después manda en orden: inicio, puntos, cierre', async () => {
    await conJornadaRequerida()
    servidor({ 'POST ': sinRed(), 'GET ': sinRed() })
    await iniciarJornada(U)
    expect(faltaJornada()).toBe(false)
    colaPuntos.encolar(U, [punto('tel-1', 5), punto('tel-1', 10)])
    await sincronizarJornada(U)
    jest.setSystemTime(LAS_0804 + 9 * 3_600_000)
    await cerrarJornada(U)
    expect(faltaJornada()).toBe(true)
    expect(leerJornada(U).cierre).toMatchObject({ id: 'tel-1', resumen: null })

    mockPedido.mockReset()
    servidor({
      'POST /Jornadas': propia(), 'POST /posiciones': { recibidas: 2, descartadas: 0, jornadaAbierta: true, enVivoHasta: null },
      'POST /cerrar': propia({ cerradaEn: '2026-12-21T20:04:00Z' }), 'GET /actual': actual(),
    })
    await expect(refrescarJornada(U)).resolves.toBe('alDia')
    expect(hechos()).toEqual(['POST ', 'POST /tel-1/posiciones', 'POST /tel-1/cerrar', 'GET /actual'])
    expect(mockPedido.mock.calls[0][2]).toEqual({ id: 'tel-1', iniciadaEn: '2026-12-21T11:04:00.000Z', conUbicacion: true })
    expect(mockPedido.mock.calls[2][2]).toEqual({ cerradaEn: '2026-12-21T20:04:00.000Z' })
    expect(leerJornada(U)).toMatchObject({ pendientes: [], cierre: { resumen } })
    expect(colaPuntos.leer(U)).toEqual([])
  })

  it('si el servidor ya tenía otra abierta, usa su id y le pasa todos los puntos antes de mandarlos', async () => {
    await iniciarJornada(U)
    colaPuntos.encolar(U, [punto('tel-1', 5), punto('tel-1', 10)])
    servidor({
      'POST /Jornadas': propia({ id: 'serv-9', iniciadaEn: '2026-12-21T10:30:00Z' }),
      'POST /posiciones': { recibidas: 2, descartadas: 0, jornadaAbierta: true, enVivoHasta: null },
    })
    await sincronizarJornada(U)
    expect(hechos()).toEqual(['POST ', 'POST /serv-9/posiciones'])
    expect((mockPedido.mock.calls[1][2] as { posiciones: unknown[] }).posiciones).toHaveLength(2)
    expect(JSON.stringify(mockPedido.mock.calls[1][2])).not.toContain('jornadaId')
    expect(leerJornada(U).jornada).toMatchObject({ id: 'serv-9', iniciadaEn: '2026-12-21T10:30:00Z' })
  })

  it('iniciada y cerrada sin señal con otra abierta en el servidor: también el cierre va al id del servidor', async () => {
    await iniciarJornada(U)
    colaPuntos.encolar(U, [punto('tel-1', 5)])
    await cerrarJornada(U)
    servidor({
      'POST /Jornadas': propia({ id: 'serv-9' }), 'POST /posiciones': { jornadaAbierta: true, enVivoHasta: null }, 'POST /cerrar': propia({ id: 'serv-9' }),
    })
    await sincronizarJornada(U)
    expect(hechos()).toEqual(['POST ', 'POST /serv-9/posiciones', 'POST /serv-9/cerrar'])
    expect(leerJornada(U).cierre).toMatchObject({ id: 'serv-9', resumen })
  })

  it('dos toques en "Iniciar jornada" abren una sola', async () => {
    await Promise.all([iniciarJornada(U), iniciarJornada(U)])
    expect(leerJornada(U).pendientes).toHaveLength(1)
  })

  it('sin permiso de ubicación la jornada empieza igual, marcada sin ubicación, y no arranca el GPS', async () => {
    await conJornadaRequerida()
    loc.requestForegroundPermissionsAsync.mockResolvedValue(permiso(false))
    loc.startLocationUpdatesAsync.mockClear()
    await iniciarJornada(U)
    expect(faltaJornada()).toBe(false)
    expect(leerJornada(U).jornada?.conUbicacion).toBe(false)
    expect(loc.startLocationUpdatesAsync).not.toHaveBeenCalled()
  })

  it('si después da o saca el permiso desde los ajustes, el servidor se entera', async () => {
    await iniciarJornada(U)
    servidor({ 'POST /Jornadas': propia() })
    await sincronizarJornada(U)
    loc.getForegroundPermissionsAsync.mockResolvedValue(permiso(false))
    await revisarRegistro(U)
    servidor({ 'PUT /ubicacion': propia({ conUbicacion: false }) })
    await sincronizarJornada(U)
    expect(mockPedido).toHaveBeenLastCalledWith('PUT', '/api/v1/Jornadas/tel-1/ubicacion', { conUbicacion: false })
    expect(leerJornada(U).pendientes).toEqual([])
  })

  it('activa la ubicación y cierra sin señal: el servidor también se entera de la ubicación, antes del cierre', async () => {
    loc.requestForegroundPermissionsAsync.mockResolvedValue(permiso(false))
    loc.getForegroundPermissionsAsync.mockResolvedValue(permiso(false))
    await iniciarJornada(U)
    servidor({ 'POST /Jornadas': propia({ conUbicacion: false }) })
    await sincronizarJornada(U)
    loc.getForegroundPermissionsAsync.mockResolvedValue(permiso(true))
    await revisarRegistro(U)
    colaPuntos.encolar(U, [punto('tel-1', 10)])
    await cerrarJornada(U)
    mockPedido.mockReset()
    servidor({
      'PUT /ubicacion': propia(), 'POST /posiciones': { jornadaAbierta: true, enVivoHasta: null }, 'POST /cerrar': propia({ cerradaEn: '2026-12-21T20:04:00Z' }),
    })
    await expect(sincronizarJornada(U)).resolves.toBe('alDia')
    expect([...hechos()].sort()).toEqual(['POST /tel-1/cerrar', 'POST /tel-1/posiciones', 'PUT /tel-1/ubicacion'])
    expect(hechos().at(-1)).toBe('POST /tel-1/cerrar')
    expect(mockPedido).toHaveBeenCalledWith('PUT', '/api/v1/Jornadas/tel-1/ubicacion', { conUbicacion: true })
  })

  it('si el servidor rechaza el aviso de ubicación, el cierre sale igual', async () => {
    await iniciarJornada(U)
    servidor({ 'POST /Jornadas': propia() })
    await sincronizarJornada(U)
    loc.getForegroundPermissionsAsync.mockResolvedValue(permiso(false))
    await revisarRegistro(U)
    await cerrarJornada(U)
    servidor({ 'PUT /ubicacion': new ApiError(400, 'no'), 'POST /cerrar': propia({ cerradaEn: '2026-12-21T20:04:00Z' }) })
    await sincronizarJornada(U)
    expect(hechos().at(-1)).toBe('POST /tel-1/cerrar')
    expect(leerJornada(U).pendientes).toEqual([])
  })

  it('dos toques en iniciar y en cerrar, y tres envíos a la vez, mandan un solo pedido de cada uno', async () => {
    await Promise.all([iniciarJornada(U), iniciarJornada(U)])
    colaPuntos.encolar(U, [punto('tel-1', 1)])
    await Promise.all([cerrarJornada(U), cerrarJornada(U)])
    servidor({ 'POST /Jornadas': propia(), 'POST /posiciones': { jornadaAbierta: true, enVivoHasta: null }, 'POST /cerrar': propia({ cerradaEn: '2026-12-21T20:04:00Z' }) })
    await Promise.all([sincronizarJornada(U), sincronizarJornada(U), sincronizarJornada(U)])
    expect(hechos()).toEqual(['POST ', 'POST /tel-1/posiciones', 'POST /tel-1/cerrar'])
    expect(leerJornada(U).pendientes).toEqual([])
  })

  it('un inicio que el servidor rechaza siempre no frena la jornada del día siguiente', async () => {
    mockPedido.mockImplementation(async (_m: string, u: string, b?: { id?: string; iniciadaEn?: string }) => {
      if (u.endsWith('/Jornadas') && b?.id === 'tel-1') throw new ApiError(400, 'no')
      return propia({ id: b?.id ?? 'x', iniciadaEn: b?.iniciadaEn })
    })
    await iniciarJornada(U)
    await cerrarJornada(U)
    await sincronizarJornada(U)
    expect(leerJornada(U).pendientes.map((p) => p.tipo)).toEqual(['iniciar', 'cerrar'])
    jest.setSystemTime(LAS_0804 + 24 * 3_600_000 + 60_000)
    await iniciarJornada(U)
    await sincronizarJornada(U)
    expect(leerJornada(U).pendientes).toEqual([])
  })

  it('con la hora del teléfono adelantada el servidor contesta 400: insiste y no pierde la jornada', async () => {
    await iniciarJornada(U)
    colaPuntos.encolar(U, [punto('tel-1', 5)])
    servidor({ 'POST /Jornadas': new ApiError(400, 'futuro') })
    await expect(sincronizarJornada(U)).resolves.toBe('sinSenal')
    expect(leerJornada(U).jornada?.id).toBe('tel-1')
    expect(colaPuntos.leer(U)).toHaveLength(1)
  })

  it('los puntos van de a 100 por llamada', async () => {
    await iniciarJornada(U)
    colaPuntos.encolar(U, Array.from({ length: 130 }, (_, i) => punto('tel-1', i)))
    servidor({ 'POST /Jornadas': propia(), 'POST /posiciones': { jornadaAbierta: true, enVivoHasta: null } })
    await sincronizarJornada(U)
    const lotes = mockPedido.mock.calls.filter(([, u]) => String(u).endsWith('/posiciones')).map(([, , b]) => (b as { posiciones: unknown[] }).posiciones.length)
    expect(lotes).toEqual([100, 30])
  })
})

describe('cierre automático (S3)', () => {
  it('a las 21:00 la jornada deja de estar abierta aunque no haya señal, y avisa la hora', async () => {
    await conJornadaRequerida()
    await iniciarJornada(U)
    jest.setSystemTime(Date.parse(CIERRE))
    expect(faltaJornada()).toBe(true)
    expect(leerJornada(U)).toMatchObject({ jornada: null, avisoCierre: { jornadaId: 'tel-1', hora: '21:00' } })
  })

  it('"Entendido" se manda una vez y una respuesta vieja del servidor no vuelve a mostrar el aviso', async () => {
    const pendiente = { cierreAutomaticoPendiente: { jornadaId: 'j0', fecha: '2026-12-20', hora: '21:00' } }
    servidor({ 'GET /actual': actual(pendiente), 'POST /visto': undefined })
    await refrescarJornada(U)
    expect(leerJornada(U).avisoCierre).toEqual({ jornadaId: 'j0', hora: '21:00' })
    marcarCierreVisto(U)
    await refrescarJornada(U)
    expect(hechos().filter((h) => h.includes('visto'))).toEqual(['POST /j0/cierre-automatico/visto'])
    expect(leerJornada(U).avisoCierre).toBeNull()
  })
})

describe('cierre automático y servidor que contesta distinto', () => {
  it('con la hora del teléfono adelantada el servidor la da por abierta: el aviso ya leído no vuelve', async () => {
    await iniciarJornada(U)
    servidor({ 'POST /Jornadas': propia() })
    await sincronizarJornada(U)
    jest.setSystemTime(Date.parse(CIERRE) + 5_000)
    expect(leerJornada(U).avisoCierre).not.toBeNull()
    marcarCierreVisto(U)
    servidor({ 'POST /visto': undefined, 'GET /actual': actual({ jornada: propia() }) })
    await refrescarJornada(U)
    expect(leerJornada(U)).toMatchObject({ jornada: null, avisoCierre: null })
  })

  it.each([['antes', true], ['después', false]])('el inicio vuelve con otro id (dos teléfonos) y leyó el aviso %s: el "visto" va a ese id', async (_n, vistoAntes) => {
    await iniciarJornada(U)
    jest.setSystemTime(Date.parse(CIERRE) + 60_000)
    cambiarJornada(U, (e) => e)
    if (vistoAntes) marcarCierreVisto(U)
    servidor({ 'POST /Jornadas': propia({ id: 'serv-9', cerradaEn: CIERRE, cerradaSola: true }), 'POST /visto': undefined })
    await sincronizarJornada(U)
    if (!vistoAntes) marcarCierreVisto(U)
    await sincronizarJornada(U)
    expect(hechos()).toEqual(['POST ', 'POST /serv-9/cierre-automatico/visto'])
    // La respuesta vieja que todavía lo trae pendiente no lo vuelve a mostrar.
    servidor({ 'GET /actual': actual({ cierreAutomaticoPendiente: { jornadaId: 'serv-9', fecha: '2026-12-21', hora: '21:00' } }) })
    await refrescarJornada(U)
    expect(leerJornada(U).avisoCierre).toBeNull()
  })
})

describe('cada persona, lo suyo', () => {
  it('lo de una persona no se ve ni se manda con la sesión de otra, y sigue ahí cuando vuelve', async () => {
    await iniciarJornada(U)
    colaPuntos.encolar(U, [punto('tel-1', 5)])
    useAuthStore.setState({ user: null, isAuthenticated: false } as never)
    entra('otra')
    await expect(sincronizarJornada(U)).resolves.toBe('sinSenal')
    expect(mockPedido).not.toHaveBeenCalled()
    expect(leerJornada('otra')).toMatchObject({ jornada: null, pendientes: [] })
    expect(colaPuntos.leer('otra')).toEqual([])
    expect(leerJornada(U).jornada?.id).toBe('tel-1')
    expect(colaPuntos.leer(U)).toHaveLength(1)
  })

  it('si cambia la sesión mientras contesta el inicio, los puntos no salen con el token de la otra persona', async () => {
    await iniciarJornada(U)
    colaPuntos.encolar(U, [punto('tel-1', 5)])
    mockPedido.mockImplementation(async () => { entra('otra'); return propia() })
    await sincronizarJornada(U)
    expect(hechos()).toEqual(['POST '])
  })
})

it('"Listo" en el resumen no vuelve a ofrecer iniciar ese mismo día', async () => {
  await iniciarJornada(U)
  await cerrarJornada(U)
  descartarResumen(U)
  expect(leerJornada(U).cierre).toBeNull()
  expect(useUiJornada.getState().soloConsultarEl).toBe('2026-12-21')
})

it('"Listo" sobre el resumen de ayer no oculta el pedido de iniciar la jornada de hoy', async () => {
  await iniciarJornada(U)
  await cerrarJornada(U)
  jest.setSystemTime(LAS_0804 + 24 * 3_600_000)
  descartarResumen(U)
  expect(leerJornada(U).cierre).toBeNull()
  expect(useUiJornada.getState().soloConsultarEl).toBeNull()
})
