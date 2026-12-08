import React from 'react'
import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { CobroEnPasos } from '../CobroEnPasos'
import { api } from '@/core/api/client'
import { storage } from '@/core/utils/storage'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { cajaActivaDe, estadoDeCuenta, fichaConCuentas } from '../../__testing__/servidor'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import { revalidarCobro } from '../../hooks/revalidarCobro'
import { formCobroVacio } from '../../lib/lineasCobro'

jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn(), postConSobre: jest.fn() },
  API_URL: '',
}))

const get = api.get as jest.Mock
const post = api.postConSobre as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(20_000)
const MEDIOS = [
  { id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true },
  { id: 'm-ef', nombre: 'Efectivo', requiereCaja: true, esCheque: false, activo: true },
]
const CLAVE = 'cobro:socio-1'

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }])
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/gastos/medios-pago') return MEDIOS
    if (url.startsWith('/api/v1/Cajas/activa')) return cajaActivaDe(url)
    if (url.startsWith('/api/v1/deudas/socios/')) return []
    if (url.endsWith('/estado-cuenta')) return estadoDeCuenta()
    return fichaConCuentas()
  })
  post.mockResolvedValue({ data: 'p1', sobre: { statusCode: 200, succeeded: true, data: 'p1' } })
})

describe('revalidarCobro: un borrador viejo contra lo de hoy', () => {
  const conMedios = () => ({ ...formCobroVacio(), monto: '500', medioPagoId: 'm-tr', otrosMedios: [{ medioPagoId: 'm-ef', monto: '200', esCheque: false, requiereCaja: true }] })

  it('deja todo si los medios siguen disponibles', () => {
    const f = conMedios()
    const r = revalidarCobro(f, { medios: new Set(['m-tr', 'm-ef']) })
    expect(r.f).toEqual(f)
    expect(r.cambios).toEqual([])
  })

  it('saca el medio que ya no se puede operar y avisa; el otro queda', () => {
    const r = revalidarCobro(conMedios(), { medios: new Set(['m-ef']) })
    expect(r.f.medioPagoId).toBe('m-ef')
    expect(r.f.monto).toBe('200')
    expect(r.f.otrosMedios).toEqual([])
    expect(r.cambios).toEqual(['Sacamos un medio de pago que ya no está disponible.'])
  })

  it('saca la cuenta que ya no está y el depósito guardado; sin lista de cuentas no saca nada', () => {
    const f = { ...conMedios(), cuentaPropiaId: 'c-vieja', depositoId: 'dep-viejo' }
    const sin = revalidarCobro(f, { medios: new Set(['m-tr', 'm-ef']), cuentas: new Set(['c-nueva']) })
    expect(sin.f.cuentaPropiaId).toBeNull()
    expect(sin.f.depositoId).toBeNull()
    expect(sin.cambios).toHaveLength(1)
    expect(revalidarCobro(f, { medios: new Set(['m-tr', 'm-ef']) }).f.cuentaPropiaId).toBe('c-vieja')
  })
})

const presionar = async (nombre: string | RegExp) => userEvent.press(await screen.findByRole('button', { name: nombre }, ESPERA))
const opcionesDelAviso = () => (useCambiosSinGuardar as jest.Mock).mock.calls.at(-1)![1]

/** Paso 3 con un medio cargado: lo mínimo que ya es trabajo. */
async function cargarTransferencia(monto: string) {
  await presionar('Continuar a medios')
  await presionar('Agregar un medio')
  await userEvent.press(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA))
  fireEvent.changeText(screen.getByLabelText('Monto'), monto)
  await presionar('Agregar este medio')
}
const guardado = (clave: string) => leerBorrador<{ f: { monto: string; medioPagoId: string | null } }>(clave)?.valor

describe.each([
  ['cliente', 'cobro:c1', 'el cobro', 'Registrar cobro de'],
  ['proveedor', 'pago:c1', 'el pago', 'Registrar pago de'],
] as const)('cobro en pasos (%s): trabaja con el borrador (S1, S2)', (contraparte, clave, que, registrarTexto) => {
  const abrir = () => renderConQuery(<CobroEnPasos socioId="c1" contraparte={contraparte} onVolver={jest.fn()} />)

  it('B: lo cargado se guarda solo, sin salir, y al volver se retoma con el aviso, el medio y el monto', async () => {
    const primera = abrir()
    await cargarTransferencia('1.000')
    await waitFor(() => expect(guardado(clave)).toBeTruthy(), ESPERA)
    expect(guardado(clave)!.f).toMatchObject({ monto: '1.000', medioPagoId: 'm-tr' })
    primera.unmount()

    abrir()
    expect(await screen.findByText(`Retomaste ${que} que dejaste.`, {}, ESPERA)).toBeTruthy()
    expect(await screen.findByRole('button', { name: /^Editar Transferencia/ }, ESPERA)).toBeTruthy()
  })

  it('A: con datos cargados avisa al salir (Guardar, Descartar, Seguir editando); vacío, no', async () => {
    abrir()
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    expect(opcionesDelAviso()).toMatchObject({ hayDatos: false })
    await cargarTransferencia('1.000')
    await waitFor(() => expect(opcionesDelAviso()).toMatchObject({ hayDatos: true, ruta: contraparte === 'proveedor' ? '/(tabs)/tesoreria/pagos/pagar' : '/(tabs)/cuentas/cobro' }), ESPERA)
    expect(opcionesDelAviso().borrador).toEqual({ guardar: expect.any(Function), descartar: expect.any(Function), resumen: expect.any(Function) })
  })

  it('A: Guardar deja el borrador ya mismo; Descartar lo borra', async () => {
    abrir()
    await cargarTransferencia('2.000')
    await waitFor(() => expect(opcionesDelAviso().hayDatos).toBe(true), ESPERA)
    await opcionesDelAviso().borrador.guardar()
    expect(guardado(clave)!.f.monto).toBe('2.000')
    await opcionesDelAviso().borrador.descartar()
    expect(guardado(clave)).toBeUndefined()
  })

  it('B: Descartar en el aviso vuelve el formulario a vacío y borra lo guardado', async () => {
    guardarBorrador(clave, { f: { ...formCobroVacio(), monto: '500', medioPagoId: 'm-tr' }, objetivo: null, paso: 3 })
    abrir()
    await userEvent.press(await screen.findByRole('button', { name: `Descartar ${que}` }, ESPERA))
    expect(screen.queryByText(`Retomaste ${que} que dejaste.`)).toBeNull()
    expect(guardado(clave)).toBeUndefined()
  })

  it('E: al retomar saca el medio que ya no se puede operar y lo avisa', async () => {
    guardarBorrador(clave, { f: { ...formCobroVacio(), monto: '500', medioPagoId: 'm-borrado' }, objetivo: null, paso: 3 })
    abrir()
    expect(await screen.findByText('Sacamos un medio de pago que ya no está disponible.', {}, ESPERA)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull()
  })

  it('E: lo retomado se manda con la misma clave de idempotencia que el primer intento', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'))
    const primera = abrir()
    await cargarTransferencia('3.000')
    await presionar('Continuar a confirmar')
    await presionar(new RegExp(`^${registrarTexto}`))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1), ESPERA)
    await waitFor(() => expect(guardado(clave)).toBeTruthy(), ESPERA)
    primera.unmount()

    abrir()
    // Vuelve en el paso en que iba (Confirmar): se registra de una.
    await presionar(new RegExp(`^${registrarTexto}`))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2), ESPERA)
    expect(post.mock.calls[1][1].claveIdempotencia).toBe(post.mock.calls[0][1].claveIdempotencia)
    expect(post.mock.calls[1][1].lineas).toEqual(post.mock.calls[0][1].lineas)
  })

  it('al registrarse el cobro el borrador se borra', async () => {
    abrir()
    await cargarTransferencia('4.000')
    await waitFor(() => expect(guardado(clave)).toBeTruthy(), ESPERA)
    await presionar('Continuar a confirmar')
    await presionar(new RegExp(`^${registrarTexto}`))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1), ESPERA)
    await waitFor(() => expect(guardado(clave)).toBeUndefined(), ESPERA)
  })
})

describe('abrir el cobro sin cliente elegido (Inicio, menú)', () => {
  it('B: vuelve solo al cliente y al paso donde se dejó, con el aviso', async () => {
    const primera = renderConQuery(<CobroEnPasos socioId="c1" onVolver={jest.fn()} />)
    await cargarTransferencia('1.500')
    await waitFor(() => expect(guardado('cobro:c1')).toBeTruthy(), ESPERA)
    await waitFor(() => expect(leerBorrador('cobro:ultimo')).toBeTruthy(), ESPERA)
    primera.unmount()

    renderConQuery(<CobroEnPasos onVolver={jest.fn()} />)
    expect(await screen.findByText('Retomaste el cobro que dejaste.', {}, ESPERA)).toBeTruthy()
    expect(await screen.findByText('Paso 3 de 4', {}, ESPERA)).toBeTruthy()
  })

  it('C: un borrador vencido no se retoma: abre en el paso 1', async () => {
    guardarBorrador('cobro:c1', { f: { ...formCobroVacio(), monto: '9' }, objetivo: null, paso: 3 }, Date.now() - 25 * 3_600_000)
    guardarBorrador('cobro:ultimo', { socioId: 'c1' }, Date.now() - 25 * 3_600_000)
    renderConQuery(<CobroEnPasos onVolver={jest.fn()} />)
    expect(await screen.findByText('Paso 1 de 4', {}, ESPERA)).toBeTruthy()
  })
})
