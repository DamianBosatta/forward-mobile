import { dehydrate, QueryClient } from '@tanstack/react-query'
import type { PersistedClient } from '@tanstack/react-query-persist-client'
import { serializarCliente } from '../persistConfig'

jest.mock('../../utils/storage', () => ({ storage: { set: jest.fn(), getString: jest.fn(), remove: jest.fn() } }))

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
    expect(JSON.parse(texto).clientState.queries.find((q: { queryKey: string[] }) => q.queryKey[0] === 'chico').state.data).toEqual({ v: 2 })
    expect(JSON.parse(texto).clientState.queries.find((q: { queryKey: string[] }) => q.queryKey[0] === 'catalogo').state.data).toEqual(catalogo)
  })
})
