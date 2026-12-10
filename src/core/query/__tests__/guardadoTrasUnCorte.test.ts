import { dehydrate, hydrate, QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { mmkvPersister } from '../persistConfig'
import { opcionesDePersistencia } from '../queryClient'

// Un almacén en memoria con la forma de MMKV que usa el persister.
jest.mock('../../utils/storage', () => {
  const datos = new Map<string, string>()
  return { storage: { set: (k: string, v: string) => { datos.set(k, v) }, getString: (k: string) => datos.get(k), remove: (k: string) => datos.delete(k) } }
})

const corte = () => Object.assign(new Error('Aborted'), { name: 'AbortError' })

/** Había un dato bueno, el refresco falló con `error`, la app guardó y se volvió a abrir: qué encuentra. */
async function reabrirTras(error: Error, clave: string[]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  qc.setQueryData(clave, { stock: 12 }, { updatedAt: 1_000 })
  await qc.fetchQuery({ queryKey: clave, queryFn: () => Promise.reject(error), staleTime: 0 }).catch(() => {})
  expect(qc.getQueryState(clave)).toMatchObject({ status: 'error', data: { stock: 12 } })
  await mmkvPersister.persistClient({ timestamp: 1, buster: 'v1', clientState: dehydrate(qc, opcionesDePersistencia) })
  const otra = new QueryClient()
  hydrate(otra, (await mmkvPersister.restoreClient())?.clientState)
  return otra.getQueryState(clave)
}

describe('un refresco que no tuvo respuesta no borra lo guardado en el teléfono', () => {
  it.each([
    ['un corte por tiempo', corte(), ['stock', 'resumen']],
    ['la red que rechaza el pedido', new TypeError('Network request failed'), ['stock', 'resumen']],
    ['el catálogo de venta, que se guarda aparte', corte(), ['catalogoVenta', 'completo']],
  ])('%s: al reabrir está el dato, con su hora y sin el error', async (_caso, error, clave) => {
    expect(await reabrirTras(error, clave)).toMatchObject({ status: 'success', data: { stock: 12 }, dataUpdatedAt: 1_000, error: null, fetchFailureReason: null })
  })

  it.each([[403], [500]])('un %i del servidor sigue sin guardarse, como antes', async (estado) => {
    expect(await reabrirTras(new ApiError(estado, 'No'), ['stock', 'resumen'])).toBeUndefined()
  })

  it('lo que no se guarda sigue sin guardarse aunque se corte', async () => {
    expect(await reabrirTras(corte(), ['ventas', 'list'])).toBeUndefined()
    expect(await reabrirTras(corte(), ['productos', 'catalogoStock'])).toBeUndefined()
  })
})
