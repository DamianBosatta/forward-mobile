import React from 'react'
import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { RegistrarCobro } from '../components/RegistrarCobro'
import { api, ApiError } from '@/core/api/client'
import { storage } from '@/core/utils/storage'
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

  it('el cobro de otro socio nunca comparte la clave', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    const primera = await cobrar('socio-a', '1.000')
    expect(await screen.findByText('Sin conexión. Revisá tu red e intentá de nuevo.', {}, ESPERA)).toBeTruthy()
    primera.unmount()

    await cobrar('socio-b', '1.000')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(claves()[1]).not.toBe(claves()[0])
  })

  it('tras un corte y salir, el cobro al mismo socio con OTRO monto repite la clave (si el primero se grabó, el servidor responde 409 y no carga otro)', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    const primera = await cobrar('socio-distinto', '1.000')
    expect(await screen.findByText('Sin conexión. Revisá tu red e intentá de nuevo.', {}, ESPERA)).toBeTruthy()
    primera.unmount()

    await cobrar('socio-distinto', '2.500')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(claves()[1]).toMatch(/^mobile-/)
    expect(claves()[1]).toBe(claves()[0])
  })

  it('tras un cobro confirmado, el próximo cobro al mismo socio (con otro monto) sale con otra clave', async () => {
    const primera = await cobrar('socio-siguiente', '1.000')
    expect(await screen.findByText('Saldo nuevo', {}, ESPERA)).toBeTruthy()
    primera.unmount()

    await cobrar('socio-siguiente', '2.500')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(claves()[1]).not.toBe(claves()[0])
  })

  it('una clave de un cobro anulado (409 sin pago) no queda guardada: el próximo intento al mismo socio sale con otra clave', async () => {
    post.mockRejectedValueOnce(Object.assign(new ApiError(409, 'Ese cobro se anuló; para volver a cobrar, empezá uno nuevo.'), {
      codigo: 'ClaveIdempotenciaDePagoAnulado',
      data: '00000000-0000-0000-0000-000000000000',
    }))
    const primera = await cobrar('socio-anulado', '1.000')
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    primera.unmount()

    await cobrar('socio-anulado', '1.000')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(claves()[1]).toMatch(/^mobile-/)
    expect(claves()[1]).not.toBe(claves()[0])
  })

  it('editar el cobro tras un corte y reenviarlo con la misma clave: al volver a entrar, el cobro editado repite esa clave', async () => {
    // A no llega; el usuario lo corrige a B y lo reenvía (la clave es la del socio, no la del monto). Esa respuesta también
    // se pierde y la app se cierra: B puede estar grabado con esa clave, así que al volver tiene que repetirla.
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    const primera = await cobrar('socio-editado', '1.000')
    expect(await screen.findByText('Sin conexión. Revisá tu red e intentá de nuevo.', {}, ESPERA)).toBeTruthy()
    fireEvent.changeText(screen.getByLabelText('Monto'), '2.500')
    await registrar()
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(JSON.stringify(post.mock.calls[1][1])).toContain('2500')
    expect(claves()[1]).toBe(claves()[0])
    primera.unmount()

    await cobrar('socio-editado', '2.500')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(3))
    expect(claves()[2]).toBe(claves()[0])
  })

  it('el cobro editado y confirmado descarta la clave: otro cobro idéntico después sale con otra clave', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    const primera = await cobrar('socio-editado-ok', '1.000')
    expect(await screen.findByText('Sin conexión. Revisá tu red e intentá de nuevo.', {}, ESPERA)).toBeTruthy()
    fireEvent.changeText(screen.getByLabelText('Monto'), '2.500')
    await registrar()
    expect(await screen.findByText('Saldo nuevo', {}, ESPERA)).toBeTruthy()
    primera.unmount()

    await cobrar('socio-editado-ok', '2.500')

    await waitFor(() => expect(post).toHaveBeenCalledTimes(3))
    expect(claves()[2]).not.toBe(claves()[0])
  })

  it('la clave del cobro se guarda en el teléfono, por usuario, antes de mandarlo: sobrevive a cerrar la app', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    await cobrar('socio-disco', '1.000')
    expect(await screen.findByText('Sin conexión. Revisá tu red e intentá de nuevo.', {}, ESPERA)).toBeTruthy()

    const guardadas = JSON.parse(storage.getString('idempotencia:u1:cobro') ?? '{}') as Record<string, { clave: string }>
    expect(Object.values(guardadas).map(g => g.clave)).toContain(claves()[0])
  })
})
