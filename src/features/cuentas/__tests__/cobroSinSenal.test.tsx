import React from 'react'
import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { RegistrarCobro } from '../components/RegistrarCobro'
import { api } from '@/core/api/client'
import { conPermisos } from '@/features/clientes/__testing__/ayuda'
import { cajaActivaDe, estadoDeCuenta, fichaConCuentas } from '../__testing__/servidor'

/**
 * MR-03 (audit 10): the cobro does not pause without signal. Rule (plan-mejoras-auditoria-10, MR-03): "para las
 * acciones que importan (iniciar y cerrar viaje, anular, cobros) usar `networkMode: 'always'` y mostrar el error de red
 * en el acto". The cobro is never sent twice: nothing resumes on its own when the signal comes back, and the retry
 * after reopening the app goes out once, with the key of the first attempt (kept on the phone, MR-02).
 */
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn(), postConSobre: jest.fn() },
  API_URL: '',
}))

const get = api.get as jest.Mock
const post = api.postConSobre as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(20_000)
const MEDIOS = [{ id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true }]
const SIN_CONEXION = 'Sin conexión. Revisá tu red e intentá de nuevo.'
const claves = () => post.mock.calls.map(([, cuerpo]) => cuerpo.claveIdempotencia as string)

let qc: QueryClient
const enPausa = () => qc.getMutationCache().getAll().filter((m) => m.state.isPaused)

/** Abre la app de cero (otro QueryClient, como al reabrirla): lo único que sigue es lo guardado en el teléfono. */
function abrirCobro(socioId: string) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}><RegistrarCobro socioId={socioId} onVolver={jest.fn()} /></QueryClientProvider>)
}

async function cargarCobro(monto: string) {
  fireEvent.changeText(await screen.findByLabelText('Monto', {}, ESPERA), monto)
  await userEvent.press(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA))
}
const registrar = () => userEvent.press(screen.getByRole('button', { name: /^Registrar cobro de/ }))

beforeEach(() => {
  jest.clearAllMocks()
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }])
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/gastos/medios-pago') return MEDIOS
    if (url.startsWith('/api/v1/Cajas/activa')) return cajaActivaDe(url)
    if (url.endsWith('/estado-cuenta')) return estadoDeCuenta()
    return fichaConCuentas()
  })
})
afterEach(() => { act(() => onlineManager.setOnline(true)) })

describe('cobro sin señal (MR-03)', () => {
  it('sin señal sale en el acto con "Sin conexión", sin quedar en pausa', async () => {
    post.mockRejectedValue(new TypeError('Network request failed'))
    abrirCobro('socio-sin-senal')
    await cargarCobro('1.000')

    act(() => onlineManager.setOnline(false))
    await registrar()

    expect(await screen.findByText(SIN_CONEXION, {}, ESPERA)).toBeTruthy()
    expect(post).toHaveBeenCalledTimes(1)
    expect(enPausa()).toHaveLength(0)
  })

  it('al volver la señal no se manda solo, y al reabrir la app el reintento sale una sola vez con la misma clave', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    post.mockResolvedValue({ data: 'p1', sobre: { statusCode: 200, succeeded: true, data: 'p1' } })
    const primera = abrirCobro('socio-reapertura')
    await cargarCobro('1.000')
    act(() => onlineManager.setOnline(false))
    await registrar()
    expect(await screen.findByText(SIN_CONEXION, {}, ESPERA)).toBeTruthy()

    act(() => onlineManager.setOnline(true))
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    expect(post).toHaveBeenCalledTimes(1)
    primera.unmount()

    abrirCobro('socio-reapertura')
    await cargarCobro('1.000')
    await registrar()

    expect(await screen.findByText('Saldo nuevo', {}, ESPERA)).toBeTruthy()
    expect(post).toHaveBeenCalledTimes(2)
    expect(claves()[1]).toMatch(/^mobile-/)
    expect(claves()[1]).toBe(claves()[0])
  })
})
