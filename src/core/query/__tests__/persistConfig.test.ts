import { dehydrate, hydrate, QueryClient } from '@tanstack/react-query'
import type { PersistedClient } from '@tanstack/react-query-persist-client'
import { mmkvPersister, registrarClienteParaRestaurar, serializarCliente } from '../persistConfig'
import { storage } from '../../utils/storage'

// Un almacén en memoria con la forma de MMKV que usa el persister.
jest.mock('../../utils/storage', () => {
  const datos = new Map<string, string>()
  return {
    storage: {
      datos,
      set: jest.fn((k: string, v: string) => { datos.set(k, v) }),
      getString: jest.fn((k: string) => datos.get(k)),
      remove: jest.fn((k: string) => datos.delete(k)),
    },
  }
})

function clienteGuardado(qc: QueryClient): PersistedClient {
  return { timestamp: 123, buster: 'v1', clientState: dehydrate(qc) }
}

describe('MP-02: el caché se guarda sin volver a serializar lo que no cambió', () => {
  it('el texto se lee igual que el de JSON.stringify (consultas, estado, metadatos y datos de cualquier forma)', () => {
    const qc = new QueryClient()
    qc.setQueryData(['productos', 'catalogoVenta', 'completo'], { items: [{ id: 'p1', nombre: 'Jabón "líquido"' }], truncado: false })
    qc.setQueryData(['n'], 7)
    qc.setQueryData(['texto'], 'hola')
    qc.setQueryData(['lista'], [1, 2, 3])
    qc.setQueryData(['vacio'], undefined)
    qc.setQueryDefaults(['meta'], {})
    qc.getQueryCache().build(qc, { queryKey: ['con-meta'], meta: { persist: true } }).setData({ ok: true })
    const cliente = clienteGuardado(qc)
    expect(JSON.parse(serializarCliente(cliente))).toEqual(JSON.parse(JSON.stringify(cliente)))
  })

  it('un caché sin consultas también sale como JSON válido', () => {
    const cliente = clienteGuardado(new QueryClient())
    expect(JSON.parse(serializarCliente(cliente))).toEqual(JSON.parse(JSON.stringify(cliente)))
  })

  it('el dato de una consulta que no cambió no se serializa de nuevo; el que cambió, sí', () => {
    const qc = new QueryClient()
    const catalogo = { items: Array.from({ length: 50 }, (_, i) => ({ id: `p${i}` })) }
    qc.setQueryData(['catalogo'], catalogo)
    qc.setQueryData(['chico'], { v: 1 })
    serializarCliente(clienteGuardado(qc))

    const stringify = jest.spyOn(JSON, 'stringify')
    qc.setQueryData(['chico'], { v: 2 })
    const texto = serializarCliente(clienteGuardado(qc))
    const sesSerializadoElCatalogo = stringify.mock.calls.some(([valor]) => valor === catalogo)
    const sesSerializadoElChico = stringify.mock.calls.some(([valor]) => (valor as { v?: number } | undefined)?.v === 2)
    stringify.mockRestore()

    expect(sesSerializadoElCatalogo).toBe(false)
    expect(sesSerializadoElChico).toBe(true)
    const queries = JSON.parse(texto).clientState.queries as Array<{ queryKey: string[]; state: { data: unknown } }>
    expect(queries.find((q) => q.queryKey[0] === 'chico')?.state.data).toEqual({ v: 2 })
    expect(queries.find((q) => q.queryKey[0] === 'catalogo')?.state.data).toEqual(catalogo)
  })
})

describe('MP-05: el catálogo no se lee entero al arrancar', () => {
  const CLAVE_CATALOGO = ['productos', 'catalogoVenta', 'completo']
  const items = Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, nombre: `Producto ${i}` }))
  const datos = (storage as unknown as { datos: Map<string, string> }).datos
  let despues: Array<() => void>

  const claveGrande = () => [...datos.keys()].filter((k) => k !== 'REACT_QUERY_OFFLINE_CACHE')
  const guardado = (qc: QueryClient) => mmkvPersister.persistClient(clienteGuardado(qc))
  const correrDiferidas = () => { const cbs = despues; despues = []; cbs.forEach((cb) => cb()) }

  beforeEach(() => {
    datos.clear()
    jest.clearAllMocks()
    despues = []
    ;(globalThis as { requestIdleCallback?: unknown }).requestIdleCallback = (cb: () => void) => { despues.push(cb); return despues.length }
  })
  afterEach(() => {
    jest.restoreAllMocks()
    delete (globalThis as { requestIdleCallback?: unknown }).requestIdleCallback
  })

  function clienteConCatalogo() {
    const qc = new QueryClient()
    qc.setQueryData(CLAVE_CATALOGO, { items, truncado: false })
    qc.setQueryData(['ventas', 'list'], [{ id: 'v1' }])
    return qc
  }

  it('el catálogo se guarda aparte y el bloque principal no lo lleva', async () => {
    await guardado(clienteConCatalogo())
    const principal = JSON.parse(datos.get('REACT_QUERY_OFFLINE_CACHE') as string)
    expect(principal.clientState.queries.map((q: { queryKey: string[] }) => q.queryKey[0])).toEqual(['ventas'])
    expect(claveGrande()).toHaveLength(1)
    expect(JSON.parse(datos.get(claveGrande()[0]) as string).state.data.items).toHaveLength(30)
  })

  it('al restaurar solo se lee el bloque principal; el catálogo entra después de las interacciones', async () => {
    await guardado(clienteConCatalogo())
    const nuevo = new QueryClient()
    registrarClienteParaRestaurar(nuevo)

    const analizar = jest.spyOn(JSON, 'parse')
    const restaurado = await mmkvPersister.restoreClient()
    const textoDelCatalogo = datos.get(claveGrande()[0]) as string
    const leyoElCatalogo = analizar.mock.calls.some(([t]) => t === textoDelCatalogo)
    analizar.mockRestore()

    expect(leyoElCatalogo).toBe(false)
    expect(restaurado?.clientState.queries.map((q) => q.queryKey[0])).toEqual(['ventas'])
    expect(nuevo.getQueryData(CLAVE_CATALOGO)).toBeUndefined()

    correrDiferidas()
    expect(nuevo.getQueryData<{ items: unknown[] }>(CLAVE_CATALOGO)?.items).toHaveLength(30)
  })

  it('un caché guardado por la versión anterior (todo en un bloque) se restaura igual', async () => {
    const qc = clienteConCatalogo()
    datos.set('REACT_QUERY_OFFLINE_CACHE', JSON.stringify(clienteGuardado(qc)))
    const restaurado = await mmkvPersister.restoreClient()
    expect(restaurado?.clientState.queries).toHaveLength(2)
  })

  it('un caché de la versión anterior no pierde el catálogo: entra al cache del cliente y el próximo guardado lo parte', async () => {
    const qc = clienteConCatalogo()
    datos.set('REACT_QUERY_OFFLINE_CACHE', JSON.stringify(clienteGuardado(qc)))
    const restaurado = await mmkvPersister.restoreClient()
    const nuevo = new QueryClient()
    hydrate(nuevo, restaurado!.clientState)
    expect(nuevo.getQueryData<{ items: unknown[] }>(CLAVE_CATALOGO)?.items).toHaveLength(30)
    await guardado(nuevo)
    expect(claveGrande()).toHaveLength(1)
    expect(JSON.parse(datos.get('REACT_QUERY_OFFLINE_CACHE') as string).clientState.queries.map((q: { queryKey: string[] }) => q.queryKey[0])).toEqual(['ventas'])
  })

  it('un bloque principal ilegible se descarta sin romper el arranque', async () => {
    datos.set('REACT_QUERY_OFFLINE_CACHE', '{"timestamp":1,"clientState":{"queries":[{"que')
    await expect(mmkvPersister.restoreClient()).resolves.toBeUndefined()
    expect(datos.has('REACT_QUERY_OFFLINE_CACHE')).toBe(false)
  })

  it('un catálogo diferido ilegible se ignora: el resto del caché entra y la app lo baja de la red', async () => {
    await guardado(clienteConCatalogo())
    datos.set(claveGrande()[0], '{"queryKey":["productos"')
    const nuevo = new QueryClient()
    registrarClienteParaRestaurar(nuevo)
    const restaurado = await mmkvPersister.restoreClient()
    expect(restaurado?.clientState.queries).toHaveLength(1)
    expect(() => correrDiferidas()).not.toThrow()
    expect(nuevo.getQueryData(CLAVE_CATALOGO)).toBeUndefined()
  })

  it('si guarda antes de que entre el catálogo, no borra el que está en disco', async () => {
    await guardado(clienteConCatalogo())
    const claves = claveGrande()
    const nuevo = new QueryClient()
    registrarClienteParaRestaurar(nuevo)
    await mmkvPersister.restoreClient()
    // Todavía sin catalogo en el cache: un guardado de otra consulta no lo pierde.
    nuevo.setQueryData(['n'], 1)
    await guardado(nuevo)
    expect(claveGrande()).toEqual(claves)
    correrDiferidas()
    expect(nuevo.getQueryData(CLAVE_CATALOGO)).toBeDefined()
  })

  it('un catálogo que no cambió no se vuelve a escribir; el que cambió, sí', async () => {
    const qc = clienteConCatalogo()
    await guardado(qc)
    const clave = claveGrande()[0]
    ;(storage.set as jest.Mock).mockClear()
    qc.setQueryData(['ventas', 'list'], [{ id: 'v2' }])
    await guardado(qc)
    expect((storage.set as jest.Mock).mock.calls.some(([k]) => k === clave)).toBe(false)
    qc.setQueryData(CLAVE_CATALOGO, { items: items.slice(0, 5), truncado: false })
    await guardado(qc)
    expect(JSON.parse(datos.get(clave) as string).state.data.items).toHaveLength(5)
  })

  it('un catálogo que ya no está en el cache se borra del disco', async () => {
    const qc = clienteConCatalogo()
    await guardado(qc)
    qc.removeQueries({ queryKey: CLAVE_CATALOGO })
    await guardado(qc)
    expect(claveGrande()).toEqual([])
  })

  it('removeClient borra todo y un catálogo pendiente ya no entra', async () => {
    await guardado(clienteConCatalogo())
    const nuevo = new QueryClient()
    registrarClienteParaRestaurar(nuevo)
    await mmkvPersister.restoreClient()
    await mmkvPersister.removeClient()
    expect([...datos.keys()]).toEqual([])
    correrDiferidas()
    expect(nuevo.getQueryData(CLAVE_CATALOGO)).toBeUndefined()
  })
})
