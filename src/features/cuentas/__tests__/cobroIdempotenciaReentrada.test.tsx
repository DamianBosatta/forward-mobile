import React from 'react'
import { act, fireEvent, renderHook, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RegistrarCobro } from '../components/RegistrarCobro'
import { useRegistrarGasto } from '@/features/gastos/api/gastos'
import { api } from '@/core/api/client'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { cajaActivaDe, estadoDeCuenta, fichaConCuentas } from '../__testing__/servidor'

jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn(), postConSobre: jest.fn() },
  API_URL: '',
}))

const get = api.get as jest.Mock
const post = api.postConSobre as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(15_000)
const MEDIOS = [{ id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true }]
const registrado = () => ({ data: 'p1', sobre: { statusCode: 200, succeeded: true, data: 'p1' } })

const claves = () => post.mock.calls.map(([, cuerpo]) => cuerpo.claveIdempotencia as string)
const qcGastos = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
const conQuery = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qcGastos}>{children}</QueryClientProvider>
const registrar = () => userEvent.press(screen.getByRole('button', { name: /^Registrar cobro de/ }))

async function cobrar(socioId: string, monto: string) {
  const pantalla = renderConQuery(<RegistrarCobro socioId={socioId} onVolver={jest.fn()} />)
  fireEvent.changeText(await screen.findByLabelText('Monto', {}, ESPERA), monto)
  await userEvent.press(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA))
  await registrar()
  return pantalla
}

beforeEach(() => {
  jest.clearAllMocks()
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }])
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/gastos/medios-pago') return MEDIOS
    if (url.startsWith('/api/v1/Cajas/activa')) return cajaActivaDe(url)
    if (url.endsWith('/estado-cuenta')) return estadoDeCuenta()
    return fichaConCuentas()
  })
  post.mockResolvedValue(registrado())
})

describe('la clave de idempotencia del cobro sobrevive a salir de la pantalla', () => {
  it('reenviar el mismo cobro tras un corte y volver a entrar reusa la clave del primer intento', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    const primera = await cobrar('socio-reentrada', '1.000')
    expect(await screen.findByText('Sin conexión. Revisá tu red e intentá de nuevo.', {}, ESPERA)).toBeTruthy()
    primera.unmount()

    await cobrar('socio-reentrada', '1.000')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(claves()[1]).toMatch(/^mobile-/)
    expect(claves()[1]).toBe(claves()[0])
  })

  it('el reenvío lleva la misma clave y el mismo cuerpo, con la moneda en pesos (la moneda no cambia la clave)', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    const primera = await cobrar('socio-moneda', '1.000')
    expect(await screen.findByText('Sin conexión. Revisá tu red e intentá de nuevo.', {}, ESPERA)).toBeTruthy()
    primera.unmount()

    await cobrar('socio-moneda', '1.000')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    const [[, cuerpo1], [, cuerpo2]] = post.mock.calls
    expect(cuerpo1.moneda).toBe('ARS')
    expect(cuerpo2).toEqual(cuerpo1)
  })

  it('tras un cobro confirmado, otro cobro idéntico sale con otra clave', async () => {
    const primera = await cobrar('socio-rotacion', '1.000')
    expect(await screen.findByText('Saldo nuevo', {}, ESPERA)).toBeTruthy()
    primera.unmount()

    await cobrar('socio-rotacion', '1.000')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(claves()[1]).not.toBe(claves()[0])
  })

  /**
   * MR-02 (audit 10): the cobro keeps its key in the encrypted per-user store, in its own list. Rule
   * (plan-mejoras-auditoria-10, MR-02): a retry after the app is killed sends the same key. Other altas left pending
   * (60 gastos without signal) must not push the cobro's key out of the store.
   */
  it('un cobro sin respuesta conserva su clave aunque otras altas dejen 60 intentos pendientes', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    const primera = await cobrar('socio-guardado', '1.000')
    expect(await screen.findByText('Sin conexión. Revisá tu red e intentá de nuevo.', {}, ESPERA)).toBeTruthy()
    primera.unmount()

    const postGasto = api.post as jest.Mock
    postGasto.mockRejectedValue(new TypeError('Network request failed'))
    const { result } = renderHook(() => useRegistrarGasto(), { wrapper: conQuery })
    for (let n = 1; n <= 60; n++) {
      await act(async () => { await result.current.mutateAsync({ monto: n } as never).catch(() => undefined) })
    }
    expect(postGasto).toHaveBeenCalledTimes(60)

    await cobrar('socio-guardado', '1.000')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(claves()[1]).toBe(claves()[0])
  })

  it('el cobro de otro socio nunca comparte la clave', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    const primera = await cobrar('socio-a', '1.000')
    expect(await screen.findByText('Sin conexión. Revisá tu red e intentá de nuevo.', {}, ESPERA)).toBeTruthy()
    primera.unmount()

    await cobrar('socio-b', '1.000')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(claves()[1]).not.toBe(claves()[0])
  })
})
