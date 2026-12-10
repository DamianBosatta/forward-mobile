import { act, renderHook } from '@testing-library/react-native'
import { focusManager, onlineManager } from '@tanstack/react-query'
import { api, descargarConAuth } from '@/core/api/client'
import { useSenalDebil } from '../senalDebil'
import { SENAL_DEBIL_MS, vigilarSenal } from '../vigiaDeSenal'

jest.mock('@/core/query/persistConfig', () => ({ mmkvPersister: { removeClient: jest.fn() } }))
jest.mock('@/src/core/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }))

/** El servidor de la prueba: cuánto tarda cada ruta (ms), `nunca`, o `corta` (la red rechaza el pedido en el acto). */
type Demora = number | 'nunca' | 'corta'
let demoraSalud: Demora = 'nunca'
let demoraLectura: Demora = 'nunca'
let estadoSalud = 200
let pedidos: { url: string; metodo: string; headers: unknown }[] = []
const aSalud = () => pedidos.filter((p) => p.url.endsWith('/health'))

function fetchDePrueba(url: string, init: RequestInit = {}) {
  pedidos.push({ url, metodo: init.method ?? 'GET', headers: init.headers })
  const salud = url.endsWith('/health')
  const demora = salud ? demoraSalud : demoraLectura
  const status = salud ? estadoSalud : 200
  return new Promise((resolve, reject) => {
    if (demora === 'corta') return reject(new TypeError('Network request failed'))
    const t = demora === 'nunca' ? undefined : setTimeout(() => resolve({
      ok: status < 400, status, headers: { get: () => null }, json: async () => ({ succeeded: true, data: 'x' }), blob: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0),
    }), demora)
    init.signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
    })
  })
}

const pasar = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms) })
const sinMirar = (p: Promise<unknown>) => { p.catch(() => {}) }
const leer = (ruta = '/api/v1/Stock') => sinMirar(api.get(ruta))
const senal = () => renderHook(() => useSenalDebil()).result

let parar: () => void
beforeEach(() => {
  jest.useFakeTimers()
  global.fetch = fetchDePrueba as unknown as typeof fetch
  pedidos = []
  demoraSalud = 'nunca'
  demoraLectura = 'nunca'
  estadoSalud = 200
  onlineManager.setOnline(true)
  focusManager.setFocused(true)
  parar = vigilarSenal()
})
afterEach(() => {
  act(() => parar())
  focusManager.setFocused(undefined)
  onlineManager.setOnline(true)
  jest.useRealTimers()
})

describe('señal débil: cuándo se avisa', () => {
  it('una lectura sin respuesta y el servidor que tampoco contesta el sondeo: avisa al llegar al umbral, no antes', async () => {
    const debil = senal()
    leer()
    await pasar(SENAL_DEBIL_MS - 50)
    expect(debil.current).toBe(false)
    await pasar(100)
    expect(debil.current).toBe(true)
  })

  it('una lectura que responde rápido no sondea ni avisa', async () => {
    const debil = senal()
    demoraLectura = 300
    leer()
    await pasar(SENAL_DEBIL_MS * 3)
    expect(debil.current).toBe(false)
    expect(aSalud()).toHaveLength(0)
  })

  it('un endpoint lento con el servidor contestando no avisa, ni siquiera cuando se corta a los 15 s', async () => {
    const debil = senal()
    demoraSalud = 200
    leer('/api/v1/Lento')
    for (let i = 0; i < 16; i++) {
      await pasar(1_000)
      expect(debil.current).toBe(false)
    }
    // Mientras la lectura siga sin respuesta se vuelve a mirar, pero sin ametrallar al servidor.
    expect(aSalud().length).toBeGreaterThan(1)
    expect(aSalud().length).toBeLessThanOrEqual(4)
  })

  it('si otra lectura contesta mientras el sondeo se pierde, hay señal: no avisa', async () => {
    const debil = senal()
    leer('/api/v1/Colgado')
    await pasar(SENAL_DEBIL_MS / 2 + 500)
    demoraLectura = 100
    leer('/api/v1/Rapido')
    await pasar(SENAL_DEBIL_MS / 2)
    expect(debil.current).toBe(false)
  })

  it('un 502 del sondeo también es señal: el servidor está caído, no el teléfono', async () => {
    const debil = senal()
    demoraSalud = 200
    estadoSalud = 502
    leer()
    await pasar(SENAL_DEBIL_MS * 2)
    expect(debil.current).toBe(false)
  })

  it('una descarga larga (el PDF del catálogo, 26 s) no se mira: ni sondeo ni aviso', async () => {
    const debil = senal()
    demoraLectura = 26_000
    sinMirar(descargarConAuth('https://x/api/v1/Catalogo/pdf'))
    await pasar(26_000)
    expect(debil.current).toBe(false)
    expect(aSalud()).toHaveLength(0)
  })

  it('una escritura sin respuesta no se mira: ni sondeo ni aviso', async () => {
    const debil = senal()
    sinMirar(api.post('/api/v1/Ventas', {}))
    sinMirar(api.put('/api/v1/Ventas/1', {}))
    sinMirar(api.delete('/api/v1/Ventas/1'))
    await pasar(14_000)
    expect(debil.current).toBe(false)
    expect(aSalud()).toHaveLength(0)
  })

  it('una lectura que la red corta en el acto se sondea sin esperar', async () => {
    const debil = senal()
    demoraLectura = 'corta'
    demoraSalud = 'corta'
    leer()
    await pasar(50)
    expect(debil.current).toBe(true)
  })

  it('el sondeo va sin credenciales: no gasta el cupo por usuario ni renueva el token', async () => {
    leer()
    await pasar(SENAL_DEBIL_MS)
    expect(aSalud()).toHaveLength(1)
    expect(JSON.stringify(aSalud()[0].headers ?? {})).not.toMatch(/authorization/i)
  })
})

describe('señal débil: cómo se va', () => {
  const debilitar = async () => {
    const debil = senal()
    leer()
    await pasar(SENAL_DEBIL_MS + 50)
    expect(debil.current).toBe(true)
    return debil
  }

  it('una sola respuesta rápida no lo saca; dos seguidas sí', async () => {
    const debil = await debilitar()
    demoraLectura = 100
    leer('/api/v1/A')
    await pasar(150)
    expect(debil.current).toBe(true)
    leer('/api/v1/B')
    await pasar(150)
    expect(debil.current).toBe(false)
  })

  it('dos respuestas de la misma tanda valen por una: la segunda se tiene que pedir después de la primera', async () => {
    const debil = await debilitar()
    demoraLectura = 100
    leer('/api/v1/A')
    leer('/api/v1/B')
    await pasar(150)
    expect(debil.current).toBe(true)
  })

  it('una lectura cortada por tiempo no lo saca, y una falla en el medio vuelve a contar de cero', async () => {
    const debil = await debilitar()
    await pasar(15_000)
    expect(debil.current).toBe(true)
    demoraLectura = 100
    leer('/api/v1/A')
    await pasar(150)
    demoraLectura = 'corta'
    leer('/api/v1/B')
    await pasar(10)
    demoraLectura = 100
    leer('/api/v1/C')
    await pasar(150)
    expect(debil.current).toBe(true)
  })

  it('una respuesta lenta no cuenta como señal recuperada', async () => {
    const debil = await debilitar()
    demoraLectura = SENAL_DEBIL_MS / 2 + 100
    leer('/api/v1/A')
    await pasar(demoraLectura + 10)
    leer('/api/v1/B')
    await pasar(demoraLectura + 10)
    expect(debil.current).toBe(true)
  })

  it('sin que nadie pida nada, el sondeo nota que volvió la señal', async () => {
    const debil = await debilitar()
    demoraSalud = 100
    await pasar(10_000)
    expect(debil.current).toBe(false)
    // La lectura del principio se corta a los 15 s; después ya no queda nada en curso y nadie pregunta más.
    await pasar(5_000)
    const cuantos = aSalud().length
    await pasar(30_000)
    expect(debil.current).toBe(false)
    expect(aSalud()).toHaveLength(cuantos)
  })
})

describe('señal débil: sin red y en segundo plano', () => {
  it('si el teléfono afirma que no hay red, manda "sin conexión": el aviso de señal débil se va y no se sondea', async () => {
    const debil = senal()
    leer()
    await pasar(SENAL_DEBIL_MS + 50)
    expect(debil.current).toBe(true)
    await act(async () => { onlineManager.setOnline(false) })
    expect(debil.current).toBe(false)
    const cuantos = aSalud().length
    await pasar(30_000)
    expect(aSalud()).toHaveLength(cuantos)
  })

  it('en segundo plano no sondea ni avisa; al volver cuenta de nuevo', async () => {
    const debil = senal()
    leer()
    await pasar(500)
    await act(async () => { focusManager.setFocused(false) })
    await pasar(10_000)
    expect(aSalud()).toHaveLength(0)
    await act(async () => { focusManager.setFocused(true) })
    expect(debil.current).toBe(false)
    await pasar(SENAL_DEBIL_MS - 50)
    expect(debil.current).toBe(false)
    await pasar(100)
    expect(debil.current).toBe(true)
  })
})
