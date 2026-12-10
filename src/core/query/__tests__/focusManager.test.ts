import { AppState, type AppStateStatus } from 'react-native'
import { focusManager, QueryObserver } from '@tanstack/react-query'
import { conectarFocoConAppState } from '../focusManager'
import { crearQueryClient } from '../queryClient'

describe('focusManager follows AppState', () => {
  let emitir: (estado: AppStateStatus) => void
  let addSpy: jest.SpyInstance

  beforeEach(() => {
    jest.useFakeTimers()
    addSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, oyente) => {
      emitir = oyente as (estado: AppStateStatus) => void
      return { remove: jest.fn() }
    })
  })

  afterEach(() => {
    jest.useRealTimers()
    addSpy.mockRestore()
    focusManager.setEventListener(() => () => {})
    focusManager.setFocused(undefined)
  })

  it('is unfocused in background and a refetchInterval query stops polling; back to active it polls again', async () => {
    const qc = crearQueryClient({ retry: false })
    const queryFn = jest.fn().mockResolvedValue('ok')
    const baja = new QueryObserver(qc, { queryKey: ['poll'], queryFn, refetchInterval: 1_000 }).subscribe(() => {})
    await jest.advanceTimersByTimeAsync(0)
    const inicial = queryFn.mock.calls.length

    emitir('background')
    expect(focusManager.isFocused()).toBe(false)
    await jest.advanceTimersByTimeAsync(5_000)
    expect(queryFn).toHaveBeenCalledTimes(inicial)

    emitir('active')
    expect(focusManager.isFocused()).toBe(true)
    await jest.advanceTimersByTimeAsync(2_500)
    expect(queryFn.mock.calls.length).toBeGreaterThan(inicial)
    baja()
  })
})

describe('focusManager reconnects after Android recreates the activity', () => {
  const appState = AppState as unknown as { currentState: string }
  const original = appState.currentState
  let oyentes: Set<(estado: AppStateStatus) => void>
  let addSpy: jest.SpyInstance

  /** As the system does it: the state always changes, whether or not anybody listens. */
  const pasarA = (estado: AppStateStatus) => {
    appState.currentState = estado
    oyentes.forEach((oyente) => oyente(estado))
  }

  beforeEach(() => {
    oyentes = new Set()
    addSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, oyente) => {
      const propio = oyente as (estado: AppStateStatus) => void
      oyentes.add(propio)
      return { remove: () => { oyentes.delete(propio) } }
    })
  })

  afterEach(() => {
    addSpy.mockRestore()
    appState.currentState = original
    focusManager.setEventListener(() => () => {})
    focusManager.setFocused(undefined)
  })

  it('recovers the focus when "active" fired with nobody listening', () => {
    appState.currentState = 'active'
    conectarFocoConAppState()
    const bajaVieja = focusManager.subscribe(() => {})
    pasarA('background')
    bajaVieja()
    expect(oyentes.size).toBe(0)
    pasarA('active')
    expect(focusManager.isFocused()).toBe(false)

    const bajaNueva = focusManager.subscribe(() => {})
    expect(focusManager.isFocused()).toBe(true)
    bajaNueva()
  })

  it.each(['background', 'inactive', 'unknown'])('connecting while the state is %s does not change the focus', (estado) => {
    appState.currentState = estado
    const alCambiar = jest.fn()
    const baja = focusManager.subscribe(alCambiar)
    for (const foco of [true, false]) {
      focusManager.setFocused(foco)
      alCambiar.mockClear()
      conectarFocoConAppState()
      expect(focusManager.isFocused()).toBe(foco)
      expect(alCambiar).not.toHaveBeenCalled()
    }
    baja()
  })
})
