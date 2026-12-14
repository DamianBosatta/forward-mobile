import React from 'react'
import { AppState } from 'react-native'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { ESPERA_ENTRE_REVISIONES_MS, useActualizacionLista } from '@/core/updates/useActualizacionPendiente'
import { AvisoDeActualizacion } from '../AvisoDeActualizacion'

const mockUpdates = {
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
}
let mockPresente = true
jest.mock('expo-updates', () => {
  if (!mockPresente) throw new Error('Cannot find native module')
  return mockUpdates
})

let cambio: ((e: string) => void) | null = null
const TEXTO = 'Hay una versión nueva de Forward.'
const pintar = async () => { render(<AvisoDeActualizacion />); await act(async () => {}) }

describe.each(TEMAS)('aviso de versión nueva (%s)', (tema) => {
  beforeEach(() => {
    jest.clearAllMocks()
    useActualizacionLista.setState({ pendiente: false })
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] })
    jest.setSystemTime(new Date('2026-12-13T10:00:00Z'))
    conTema(tema)
    mockPresente = true
    mockUpdates.isEnabled = true
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: false })
    mockUpdates.fetchUpdateAsync.mockResolvedValue({ isNew: true })
    mockUpdates.reloadAsync.mockResolvedValue(undefined)
    cambio = null
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (e: string) => void) => {
      cambio = fn
      return { remove: jest.fn() }
    }) as never)
  })
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks() })

  it('sin actualización pendiente no muestra nada', async () => {
    await pintar()
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1)
    expect(mockUpdates.fetchUpdateAsync).not.toHaveBeenCalled()
    expect(screen.queryByText(TEXTO)).toBeNull()
  })

  it('con una actualización bajada muestra el aviso, y Actualizar recarga la app', async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true })
    await pintar()
    expect(screen.getByText(TEXTO)).toBeTruthy()
    await userEvent.press(screen.getByText('Actualizar'))
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1)
  })

  it('"Ahora no" lo oculta sin recargar', async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true })
    await pintar()
    await userEvent.press(screen.getByText('Ahora no'))
    expect(screen.queryByText(TEXTO)).toBeNull()
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled()
  })

  it('al volver a primer plano revisa de nuevo, pero no antes de 15 minutos', async () => {
    await pintar()
    await act(async () => { cambio?.('active') })
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1)
    jest.setSystemTime(Date.now() + ESPERA_ENTRE_REVISIONES_MS + 1)
    await act(async () => { cambio?.('background') })
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1)
    await act(async () => { cambio?.('active') })
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(2)
  })

  it('si la descarga falla no muestra nada ni rompe', async () => {
    mockUpdates.checkForUpdateAsync.mockRejectedValue(new Error('sin señal'))
    await pintar()
    expect(screen.queryByText(TEXTO)).toBeNull()
  })

  it('con las actualizaciones apagadas no pide nada', async () => {
    mockUpdates.isEnabled = false
    await pintar()
    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled()
    expect(screen.queryByText(TEXTO)).toBeNull()
  })

  it('sin el módulo nativo no muestra nada y no falla', async () => {
    mockPresente = false
    await pintar()
    expect(screen.queryByText(TEXTO)).toBeNull()
  })
})
