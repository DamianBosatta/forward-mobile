import { useParadasPospuestas, CLAVE_PARADAS_POSPUESTAS } from '../store/paradasPospuestas.store'
import { useLogisticaStore } from '../store/logistica.store'
import { zustandStorage } from '@/core/utils/storage'

jest.mock('@/core/utils/storage', () => {
  const memoria = new Map<string, string>()
  const almacen = {
    getItem: jest.fn((k: string) => memoria.get(k) ?? null),
    setItem: jest.fn((k: string, v: string) => { memoria.set(k, v) }),
    removeItem: jest.fn((k: string) => { memoria.delete(k) }),
  }
  return { ...jest.requireActual('@/core/utils/storage'), zustandStorage: almacen, zustandStorageMudadoDesde: () => almacen }
})

const guardado = () => JSON.parse((zustandStorage.getItem(CLAVE_PARADAS_POSPUESTAS) as string) ?? 'null')

describe('paradasPospuestas (el orden local del chofer)', () => {
  beforeEach(() => useParadasPospuestas.getState().olvidarTodo())

  it('guarda por viaje la hora en que se pospuso cada parada', () => {
    useParadasPospuestas.getState().posponer('h1', 'p1', 1000)
    useParadasPospuestas.getState().posponer('h2', 'p9', 2000)
    expect(useParadasPospuestas.getState().porHoja).toEqual({
      h1: { pospuestas: { p1: 1000 }, irAhora: null },
      h2: { pospuestas: { p9: 2000 }, irAhora: null },
    })
  })

  it('pospuesta otra vez, queda con la hora nueva', () => {
    useParadasPospuestas.getState().posponer('h1', 'p1', 1000)
    useParadasPospuestas.getState().posponer('h1', 'p1', 5000)
    expect(useParadasPospuestas.getState().porHoja.h1.pospuestas).toEqual({ p1: 5000 })
  })

  it('"Ir ahora" saca la parada de las pospuestas y la deja elegida; pospuesta de nuevo, deja de estar elegida', () => {
    useParadasPospuestas.getState().posponer('h1', 'p1', 1000)
    useParadasPospuestas.getState().irAhora('h1', 'p1')
    expect(useParadasPospuestas.getState().porHoja.h1).toEqual({ pospuestas: {}, irAhora: 'p1' })
    useParadasPospuestas.getState().posponer('h1', 'p1', 2000)
    expect(useParadasPospuestas.getState().porHoja.h1).toEqual({ pospuestas: { p1: 2000 }, irAhora: null })
  })

  it('sobrevive a cerrar la app: lo guardado se lee de nuevo (rehidratación)', async () => {
    useParadasPospuestas.getState().posponer('h1', 'p1', 1000)
    expect(guardado().state.porHoja.h1.pospuestas).toEqual({ p1: 1000 })
    const enDisco = zustandStorage.getItem(CLAVE_PARADAS_POSPUESTAS) as string
    useParadasPospuestas.setState({ porHoja: {} }) // la app se cerró: la memoria queda vacía (y esto pisa el disco)
    zustandStorage.setItem(CLAVE_PARADAS_POSPUESTAS, enDisco)
    await useParadasPospuestas.persist.rehydrate()
    expect(useParadasPospuestas.getState().porHoja.h1.pospuestas).toEqual({ p1: 1000 })
  })

  it('una versión que este build no conoce se descarta sin romper', async () => {
    zustandStorage.setItem(CLAVE_PARADAS_POSPUESTAS, JSON.stringify({ state: { porHoja: { h1: 'otra forma' } }, version: 99 }))
    await useParadasPospuestas.persist.rehydrate()
    expect(useParadasPospuestas.getState().porHoja).toEqual({})
  })

  it('se borra donde se borra el viaje guardado: al terminar el viaje o "Cambiar de ruta" (clearActiveTrip) y al cerrar sesión (reset)', () => {
    useParadasPospuestas.getState().posponer('h1', 'p1', 1000)
    useLogisticaStore.getState().clearActiveTrip()
    expect(useParadasPospuestas.getState().porHoja).toEqual({})
    expect(guardado().state.porHoja).toEqual({})

    useParadasPospuestas.getState().posponer('h1', 'p1', 1000)
    useLogisticaStore.getState().reset()
    expect(useParadasPospuestas.getState().porHoja).toEqual({})
  })
})
