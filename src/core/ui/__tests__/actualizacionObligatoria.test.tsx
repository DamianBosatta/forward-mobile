import React from 'react'
import { radii } from '@/libs/theme'
import { AppState, StyleSheet } from 'react-native'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { ESPERA_ANTES_DE_REINICIAR_MS, ESPERA_ENTRE_REVISIONES_MS, TOPE_DE_DESCARGA_MS, useActualizacionLista } from '@/core/updates/useActualizacionPendiente'
import { ActualizacionObligatoria, ActualizacionObligatoriaVista, TITULO_DESCARGANDO, TITULO_LISTA } from '../ActualizacionObligatoria'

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

let mockAncho = 390
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockAncho, height: 800, scale: 2, fontScale: 1 }),
}))

let cambio: ((e: string) => void) | null = null
const pintar = async () => { render(<ActualizacionObligatoria />); await act(async () => {}) }

describe.each(TEMAS)('actualización obligatoria (%s)', (tema) => {
  beforeEach(() => {
    jest.clearAllMocks()
    useActualizacionLista.setState({ pendiente: false, descargando: false })
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] })
    jest.setSystemTime(new Date('2026-12-14T10:00:00Z'))
    conTema(tema)
    mockAncho = 390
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

  it('sin actualización no pinta nada', async () => {
    await pintar()
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('actualizacion-obligatoria')).toBeNull()
  })

  it('con una actualización bajada muestra el panel sin cruz ni "después", y Actualizar ahora recarga la app', async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true })
    await pintar()
    expect(screen.getByText(TITULO_LISTA)).toBeTruthy()
    expect(screen.getByText('Es obligatoria para seguir usando la app.')).toBeTruthy()
    expect(screen.getByText('Tu pedido en curso queda guardado. Al volver, seguís donde estabas.')).toBeTruthy()
    expect(screen.queryByText('Ahora no')).toBeNull()
    expect(screen.queryByLabelText('Cerrar')).toBeNull()
    await userEvent.press(screen.getByText('Actualizar ahora'))
    // Drafts get a moment to reach the disk before the reload.
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled()
    await act(async () => { jest.advanceTimersByTime(ESPERA_ANTES_DE_REINICIAR_MS) })
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1)
  })

  it('el panel va plano: radio 16 solo arriba, sin borde ni sombra', async () => {
    useActualizacionLista.setState({ pendiente: true })
    await pintar()
    const e = StyleSheet.flatten(screen.getByTestId('panel-actualizacion').props.style)
    expect(e).toMatchObject({ borderTopLeftRadius: radii.hojaSuperior, borderTopRightRadius: radii.hojaSuperior })
    expect(e.borderWidth).toBeUndefined()
    expect(e.elevation).toBeUndefined()
  })

  it('mientras baja muestra "No cierres la app" y el botón no responde', async () => {
    let terminar: (v: { isNew: boolean }) => void = () => {}
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true })
    mockUpdates.fetchUpdateAsync.mockReturnValue(new Promise((r) => { terminar = r }))
    await pintar()
    expect(screen.getByText(TITULO_DESCARGANDO)).toBeTruthy()
    expect(screen.getByText('No cierres la app. Se reinicia sola al terminar.')).toBeTruthy()
    const boton = screen.getByTestId('actualizar-ahora')
    expect(boton.props.accessibilityState?.disabled ?? boton.props.disabled).toBe(true)
    await userEvent.press(boton)
    await act(async () => { jest.advanceTimersByTime(ESPERA_ANTES_DE_REINICIAR_MS) })
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled()
    await act(async () => { terminar({ isNew: true }) })
    expect(screen.getByText(TITULO_LISTA)).toBeTruthy()
  })

  it('no se puede cerrar con el atrás de Android', async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true })
    await pintar()
    const modal = screen.UNSAFE_getByType(require('react-native').Modal)
    expect(modal.props.visible).toBe(true)
    expect(() => modal.props.onRequestClose()).not.toThrow()
    expect(screen.getByText(TITULO_LISTA)).toBeTruthy()
  })

  it('si el reinicio falla, el botón vuelve a responder', async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true })
    mockUpdates.reloadAsync.mockRejectedValue(new Error('no pudo'))
    await pintar()
    await userEvent.press(screen.getByText('Actualizar ahora'))
    expect(screen.getByText('Reiniciando…')).toBeTruthy()
    await act(async () => { jest.advanceTimersByTime(ESPERA_ANTES_DE_REINICIAR_MS) })
    expect(screen.getByText('Actualizar ahora')).toBeTruthy()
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

  it('si la descarga falla no pinta el panel y reintenta al próximo primer plano', async () => {
    mockUpdates.checkForUpdateAsync.mockRejectedValue(new Error('sin señal'))
    await pintar()
    expect(screen.queryByTestId('actualizacion-obligatoria')).toBeNull()
    await act(async () => { cambio?.('active') })
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(2)
  })

  it('si la descarga se rechaza libera el panel y reintenta al próximo primer plano', async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true })
    mockUpdates.fetchUpdateAsync.mockRejectedValue(new Error('sin señal'))
    await pintar()
    expect(screen.queryByTestId('actualizacion-obligatoria')).toBeNull()
    expect(useActualizacionLista.getState().descargando).toBe(false)
    await act(async () => { cambio?.('active') })
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(2)
  })

  it('si la descarga no termina en 90 s libera el panel, y si termina después aparece listo', async () => {
    let terminar: (v: { isNew: boolean }) => void = () => {}
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true })
    mockUpdates.fetchUpdateAsync.mockReturnValue(new Promise((r) => { terminar = r }))
    await pintar()
    expect(screen.getByText(TITULO_DESCARGANDO)).toBeTruthy()
    await act(async () => { jest.advanceTimersByTime(TOPE_DE_DESCARGA_MS) })
    expect(screen.queryByTestId('actualizacion-obligatoria')).toBeNull()
    expect(useActualizacionLista.getState().descargando).toBe(false)
    await act(async () => { terminar({ isNew: true }) })
    expect(screen.getByText(TITULO_LISTA)).toBeTruthy()
  })

  it('con las actualizaciones apagadas no pide nada ni pinta', async () => {
    mockUpdates.isEnabled = false
    await pintar()
    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled()
    expect(screen.queryByTestId('actualizacion-obligatoria')).toBeNull()
  })

  it('sin el módulo nativo no pinta nada y no falla', async () => {
    mockPresente = false
    await pintar()
    expect(screen.queryByTestId('actualizacion-obligatoria')).toBeNull()
  })

  it.each([390, 820])('el panel se pinta con ancho %s (teléfono / tablet)', (ancho) => {
    mockAncho = ancho
    render(<ActualizacionObligatoriaVista fase="lista" onActualizar={jest.fn()} />)
    expect(StyleSheet.flatten(screen.getByTestId('panel-actualizacion').props.style)).toMatchObject({ width: '100%', maxWidth: 480 })
    expect(screen.getByText('Actualizar ahora')).toBeTruthy()
  })
})
