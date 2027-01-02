import React from 'react'
import { dehydrate, hydrate, InfiniteQueryObserver, MutationObserver, onlineManager, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react-native'
import { useCambiarContrasena } from '@/features/cuenta/api/cuenta'
import { crearQueryClient, debePersistir, inicioKeys, opcionesDePersistencia } from '../queryClient'

jest.mock('@/core/api/client', () => ({ api: { post: () => Promise.resolve(true) } }))

const consulta = (qc: ReturnType<typeof crearQueryClient>, queryKey: unknown[]) => qc.getQueryCache().find({ queryKey })!

describe('debePersistir: lo que se guarda en el teléfono', () => {
  it('una lista infinita no se guarda, aunque su clave no diga "list"', () => {
    const qc = crearQueryClient()
    qc.setQueryData(['stock-consulta', 'deposito', 'd1'], { pages: [{ items: [1] }], pageParams: [1] })
    expect(debePersistir(consulta(qc, ['stock-consulta', 'deposito', 'd1']))).toBe(false)
    qc.setQueryData(['x', 'infinite'], { items: [] })
    expect(debePersistir(consulta(qc, ['x', 'infinite']))).toBe(false)
    qc.setQueryData(['inicio', 'resumen'], { ventas: 1 })
    expect(debePersistir(consulta(qc, ['inicio', 'resumen']))).toBe(true)
  })

  it('una respuesta con datos se guarda; `null` (p. ej. servidor sin el endpoint) no', () => {
    const qc = crearQueryClient()
    qc.setQueryData(['inicio', 'resumen'], { ventas: null, compras: null, autorizacionesPendientes: null })
    expect(debePersistir(consulta(qc, ['inicio', 'resumen']))).toBe(true)

    qc.setQueryData(['inicio', 'resumen'], null)
    expect(debePersistir(consulta(qc, ['inicio', 'resumen']))).toBe(false)
  })

  it('no se guardan las listas, el catálogo ni lo marcado con persist: false', () => {
    const qc = crearQueryClient()
    qc.setQueryData(['ventas', 'list', { pageNumber: 1 }], { items: [] })
    qc.setQueryData(['productos', 'catalogoStock'], [])
    expect(debePersistir(consulta(qc, ['ventas', 'list', { pageNumber: 1 }]))).toBe(false)
    expect(debePersistir(consulta(qc, ['productos', 'catalogoStock']))).toBe(false)
  })
})

describe('lo que el servidor rechaza (403, 404) no vuelve', () => {
  const CLAVE = ['socios', 'saldo']
  const rechazo = (status: number) => Object.assign(new Error(`rechazo ${status}`), { status })
  const corte = () => Object.assign(new Error('Aborted'), { name: 'AbortError' })

  /** Una lectura ya cargada y a la vista; `responder` cambia lo que contesta el servidor y la vuelve a pedir. */
  async function cargada() {
    const qc = crearQueryClient({ retry: false, gcTime: Infinity })
    let contestar: () => Promise<unknown> = async () => ({ saldo: 100 })
    const vista = new QueryObserver(qc, { queryKey: CLAVE, queryFn: () => contestar() })
    const soltar = vista.subscribe(() => {})
    await vista.refetch()
    expect(vista.getCurrentResult().data).toEqual({ saldo: 100 })
    const responder = async (que: () => Promise<unknown>) => {
      contestar = que
      await vista.refetch()
      return vista.getCurrentResult()
    }
    return { qc, responder, soltar }
  }

  it.each([403, 404])('un %i tira lo guardado y deja el error; un corte posterior no lo trae de vuelta ni al teléfono', async (status) => {
    const { qc, responder, soltar } = await cargada()
    const rechazada = await responder(() => Promise.reject(rechazo(status)))
    expect(rechazada).toMatchObject({ status: 'error', data: undefined, error: { status } })
    expect(debePersistir(consulta(qc, CLAVE))).toBe(false)

    const cortada = await responder(() => Promise.reject(corte()))
    expect(cortada).toMatchObject({ status: 'error', data: undefined, error: { name: 'AbortError' } })
    expect(debePersistir(consulta(qc, CLAVE))).toBe(false)
    expect(dehydrate(qc, opcionesDePersistencia).queries).toHaveLength(0)
    soltar()
  })

  it('un 500 no es un rechazo: un corte posterior conserva lo último bueno', async () => {
    const { qc, responder, soltar } = await cargada()
    expect(await responder(() => Promise.reject(rechazo(500)))).toMatchObject({ status: 'error', data: { saldo: 100 } })
    expect(await responder(() => Promise.reject(corte()))).toMatchObject({ status: 'error', data: { saldo: 100 } })
    expect(debePersistir(consulta(qc, CLAVE))).toBe(true)
    soltar()
  })

  it('si después del 403 el servidor contesta, anda como siempre', async () => {
    const { qc, responder, soltar } = await cargada()
    await responder(() => Promise.reject(rechazo(403)))
    expect(await responder(async () => ({ saldo: 80 }))).toMatchObject({ status: 'success', data: { saldo: 80 }, error: null })
    expect(debePersistir(consulta(qc, CLAVE))).toBe(true)
    soltar()
  })

  it('la copia del teléfono que entra tarde (catálogo diferido) no pisa el rechazo', async () => {
    const { qc, responder, soltar } = await cargada()
    const enDisco = dehydrate(qc, opcionesDePersistencia)
    expect(enDisco.queries).toHaveLength(1)
    await responder(() => Promise.reject(rechazo(403)))
    hydrate(qc, enDisco)
    expect(qc.getQueryData(CLAVE)).toBeUndefined()
    soltar()
  })

  it('un 403 al reintentar también cuenta, aunque el último intento se corte', async () => {
    const qc = crearQueryClient({ retry: 1, retryDelay: 1, gcTime: Infinity })
    const fallas = [rechazo(403), corte()]
    let conSenal = true
    const vista = new QueryObserver(qc, { queryKey: CLAVE, queryFn: () => (conSenal ? Promise.resolve({ saldo: 100 }) : Promise.reject(fallas.shift())) })
    const soltar = vista.subscribe(() => {})
    await vista.refetch()
    conSenal = false
    await vista.refetch()
    expect(fallas).toHaveLength(0)
    expect(vista.getCurrentResult()).toMatchObject({ status: 'error', data: undefined })
    soltar()
  })

  it('lista infinita: un 403 en la página 2 tira la lista entera y pedirla de nuevo arranca de la primera', async () => {
    const qc = crearQueryClient({ retry: false, gcTime: Infinity })
    let rechazar = true
    const pedidas: unknown[] = []
    const vista = new InfiniteQueryObserver(qc, {
      queryKey: ['movimientos'],
      queryFn: async ({ pageParam }) => {
        pedidas.push(pageParam)
        if (pageParam === 2 && rechazar) throw rechazo(403)
        return { pagina: pageParam }
      },
      initialPageParam: 1,
      getNextPageParam: (_ultima, paginas) => (paginas.length < 2 ? paginas.length + 1 : undefined),
    })
    const soltar = vista.subscribe(() => {})
    await vista.refetch()
    await vista.fetchNextPage()
    // No es "falló la página siguiente de una lista a la vista": ya no hay lista.
    expect(vista.getCurrentResult()).toMatchObject({ status: 'error', data: undefined, isFetchNextPageError: false })

    rechazar = false
    pedidas.length = 0
    await vista.refetch()
    expect(pedidas).toEqual([1])
    expect(vista.getCurrentResult().data?.pages).toEqual([{ pagina: 1 }])
    soltar()
  })
})

describe('Inicio se refresca tras las mutaciones', () => {
  const colgada = <T,>(p: Promise<T>) => Promise.race([p, new Promise<'colgada'>((r) => setTimeout(() => r('colgada'), 300))])

  it('la mutación no espera a que vuelva el resumen (Inicio siempre está montado)', async () => {
    // Reloj controlado (ver el test siguiente): evita que el resumen y la mutación caigan en el mismo milisegundo.
    let ahora = 1_000_000
    const reloj = jest.spyOn(Date, 'now').mockImplementation(() => ahora)
    try {
      const qc = crearQueryClient()
      // El resumen en pantalla, con un servidor que no contesta.
      const soltar = new QueryObserver(qc, { queryKey: inicioKeys.resumen(), queryFn: () => new Promise(() => {}) }).subscribe(() => {})
      qc.setQueryData(inicioKeys.resumen(), { ventas: null, compras: null, autorizacionesPendientes: null })
      ahora += 50

      expect(await colgada(new MutationObserver(qc, { mutationFn: async () => 'ok' }).mutate())).toBe('ok')
      expect(qc.getQueryState(inicioKeys.resumen())?.isInvalidated).toBe(true)
      soltar()
    } finally {
      reloj.mockRestore()
    }
  })

  it('también tras un error (p. ej. un 409: la venta cambió); no con meta.noRefrescaInicio (una búsqueda)', async () => {
    // Reloj controlado: la regla compara `dataUpdatedAt >= submittedAt` (en ms). Con el reloj real, el resumen y la
    // mutación podían caer en el mismo milisegundo y la mutación contaba como "ya refrescada" (falla intermitente).
    let ahora = 1_000_000
    const reloj = jest.spyOn(Date, 'now').mockImplementation(() => ahora)
    try {
      const qc = crearQueryClient()
      qc.setQueryData(inicioKeys.resumen(), { ventas: null, compras: null, autorizacionesPendientes: null })
      ahora += 50
      await new MutationObserver(qc, { mutationFn: async () => 'ok', meta: { noRefrescaInicio: true } }).mutate()
      expect(qc.getQueryState(inicioKeys.resumen())?.isInvalidated).toBe(false)

      ahora += 50
      await new MutationObserver(qc, { mutationFn: () => Promise.reject(new Error('409')) }).mutate().catch(() => undefined)
      expect(qc.getQueryState(inicioKeys.resumen())?.isInvalidated).toBe(true)
    } finally {
      reloj.mockRestore()
    }
  })
})

describe('mutaciones en el teléfono', () => {
  afterEach(() => onlineManager.setOnline(true))

  it('no se guarda ninguna (no hay cola offline): tampoco el cambio de contraseña', async () => {
    const qc = crearQueryClient()
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useCambiarContrasena(), { wrapper })
    const cambio = { email: 'a@b.c', currentPassword: 'Vieja.12345', newPassword: 'Nueva.12345', confirmNewPassword: 'Nueva.12345' }

    // Terminadas.
    await act(async () => { await result.current.mutateAsync(cambio) })
    await new MutationObserver(qc, { mutationFn: async () => 'ok' }).mutate()
    expect(dehydrate(qc, opcionesDePersistencia).mutations).toHaveLength(0)

    // En vuelo.
    let soltar = () => {}
    void new MutationObserver(qc, { mutationFn: () => new Promise<void>((r) => { soltar = r }) }).mutate()
    await act(async () => {})
    expect(qc.isMutating()).toBe(1)
    expect(dehydrate(qc, opcionesDePersistencia).mutations).toHaveLength(0)
    await act(async () => { soltar() })
  })

  it('S10: sin red ninguna queda en pausa en memoria: falla en el acto, y al volver la señal no sale sola', async () => {
    const qc = crearQueryClient()
    const fn = jest.fn(async () => { throw new TypeError('Network request failed') })
    onlineManager.setOnline(false)
    const m = new MutationObserver(qc, { mutationFn: fn })
    await expect(m.mutate()).rejects.toThrow('Network request failed')
    expect(m.getCurrentResult()).toMatchObject({ isError: true, isPaused: false })
    await act(async () => { onlineManager.setOnline(true); await qc.resumePausedMutations() })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('S10: tampoco la que pasa `networkMode: undefined`: al salir de la cuenta (`clear`) no hay ninguna en pausa que se pierda', async () => {
    const qc = crearQueryClient()
    onlineManager.setOnline(false)
    const m = new MutationObserver(qc, { networkMode: undefined, mutationFn: async () => { throw new TypeError('Network request failed') } })
    const envio = m.mutate()
    envio.catch(() => {})
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    expect(qc.getMutationCache().getAll().filter((x) => x.state.isPaused)).toHaveLength(0)
    qc.clear()
    await expect(envio).rejects.toThrow('Network request failed')
  })
})

describe('REQ-01: default staleTime', () => {
  it('lists refetch after 10 s by default, not 30 s', () => {
    expect(crearQueryClient().getDefaultOptions().queries?.staleTime).toBe(10_000)
  })
})
