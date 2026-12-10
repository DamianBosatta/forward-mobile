/**
 * Audit tranche 1, S2: after the first password login the app asks whether to enter with the fingerprint next
 * time. Only a "yes" asks the server for the device permission; the password is never stored.
 */
import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { OfertaDeHuella } from '../../components/OfertaDeHuella'
import { useOfertaDeHuella } from '../../store/ofertaDeHuella.store'
import { useAuthStore } from '../../store/auth.store'

const mockActivar = jest.fn()
const mockDecline = jest.fn()
jest.mock('../../lib/permisoDeHuella', () => ({ activarHuella: (c: unknown) => mockActivar(c) }))
jest.mock('../../utils/biometrics', () => ({ declineBiometricLogin: (u: unknown) => mockDecline(u) }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn(), notification: jest.fn(), selection: jest.fn() } }))

const CREDS = { username: 'admin', password: 'secreta123' }
const PREGUNTA = '¿Querés entrar con huella la próxima vez?'

beforeEach(() => {
  jest.clearAllMocks()
  mockActivar.mockResolvedValue({ activada: true })
  mockDecline.mockResolvedValue(undefined)
  useOfertaDeHuella.getState().descartar()
  useAuthStore.setState({ isAuthenticated: true, accessToken: 't1', refreshToken: 'r1' })
})

describe('oferta de entrar con huella', () => {
  it('without a pending offer it asks nothing', () => {
    render(<OfertaDeHuella />)
    expect(screen.queryByText(PREGUNTA)).toBeNull()
  })

  it('says the password is not stored, how long the permission lasts and when it is erased', () => {
    useOfertaDeHuella.getState().ofrecer(CREDS)
    render(<OfertaDeHuella />)
    expect(screen.getByText(/^Este teléfono no guarda tu contraseña: .*Dura 90 días\. Si la sesión que abriste con tu huella se vence o te la cierran, la activás de nuevo\.$/)).toBeTruthy()
    expect(screen.queryByText(/cerrás sesión desde la app/)).toBeNull()
  })

  it('accepting activates it with what was typed and closes the question', async () => {
    useOfertaDeHuella.getState().ofrecer(CREDS)
    render(<OfertaDeHuella />)
    fireEvent.press(screen.getByText('Sí, usar huella'))
    await waitFor(() => expect(mockActivar).toHaveBeenCalledWith({ usuario: 'admin', password: 'secreta123' }))
    expect(mockDecline).not.toHaveBeenCalled()
    await waitFor(() => expect(useOfertaDeHuella.getState()).toMatchObject({ pendiente: null, falla: null }))
  })

  it('if it fails it says why, drops the password, records no decision and keeps the session', async () => {
    mockActivar.mockResolvedValue({ activada: false, motivo: 'Entrar con huella todavía no está disponible.' })
    useOfertaDeHuella.getState().ofrecer(CREDS)
    render(<OfertaDeHuella />)
    fireEvent.press(screen.getByText('Sí, usar huella'))
    expect(await screen.findByText('No se activó la huella')).toBeTruthy()
    expect(screen.getByText('Entrar con huella todavía no está disponible. Tu sesión sigue abierta. Podés activarla después en Mi cuenta.')).toBeTruthy()
    expect(useOfertaDeHuella.getState().pendiente).toBeNull()
    expect(mockDecline).not.toHaveBeenCalled()
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
    fireEvent.press(screen.getByRole('button', { name: 'Entendido' }))
    expect(screen.queryByText('No se activó la huella')).toBeNull()
  })

  it('a logout while it is being activated: the result is not shown to the next session', async () => {
    let terminar: (r: unknown) => void = () => {}
    mockActivar.mockReturnValue(new Promise((r) => { terminar = r }))
    useOfertaDeHuella.getState().ofrecer(CREDS)
    render(<OfertaDeHuella />)
    fireEvent.press(screen.getByText('Sí, usar huella'))
    await act(async () => {
      useOfertaDeHuella.getState().descartar()
      terminar({ activada: false, motivo: 'x' })
    })
    expect(useOfertaDeHuella.getState().falla).toBeNull()
    expect(screen.queryByText('No se activó la huella')).toBeNull()
  })

  it('declining stores nothing and closes the question', async () => {
    useOfertaDeHuella.getState().ofrecer(CREDS)
    render(<OfertaDeHuella />)
    expect(screen.getByText(PREGUNTA)).toBeTruthy()
    fireEvent.press(screen.getByText('Ahora no'))
    await waitFor(() => expect(mockDecline).toHaveBeenCalledWith('admin'))
    expect(mockActivar).not.toHaveBeenCalled()
    await waitFor(() => expect(useOfertaDeHuella.getState().pendiente).toBeNull())
  })

  it('with the session closed it asks nothing', () => {
    useOfertaDeHuella.getState().ofrecer(CREDS)
    useAuthStore.setState({ isAuthenticated: false, accessToken: null, refreshToken: null })
    render(<OfertaDeHuella />)
    expect(screen.queryByText(PREGUNTA)).toBeNull()
  })
})
