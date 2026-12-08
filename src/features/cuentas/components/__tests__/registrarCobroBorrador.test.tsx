import React from 'react'
import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { RegistrarCobro } from '../RegistrarCobro'
import { api } from '@/core/api/client'
import { storage } from '@/core/utils/storage'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { estadoDeCuenta, fichaConCuentas } from '../../__testing__/servidor'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import { formCobroVacio } from '../../lib/lineasCobro'

// El panel de Cuentas en tablet horizontal sigue usando RegistrarCobro: comparte borrador (`cobro:<cliente>`) con el cobro en pasos.
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn(), postConSobre: jest.fn() },
  API_URL: '',
}))

const get = api.get as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(20_000)
const opciones = () => (useCambiosSinGuardar as jest.Mock).mock.calls.at(-1)![1]
const guardado = () => leerBorrador<{ f: { monto: string } }>('cobro:c1')?.valor

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }])
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/gastos/medios-pago') return [{ id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true }]
    if (url.endsWith('/estado-cuenta')) return estadoDeCuenta()
    return fichaConCuentas()
  })
})

describe.each(['light', 'dark'])('RegistrarCobro con borrador (%s) (S1, S2)', () => {
  const abrir = () => renderConQuery(<RegistrarCobro socioId="c1" onVolver={jest.fn()} />)

  it('sin datos cargados no hay aviso al salir', async () => {
    abrir()
    await screen.findByLabelText('Monto', {}, ESPERA)
    expect(opciones()).toMatchObject({ hayDatos: false })
  })

  it('con datos: Guardar deja el borrador y al volver el monto está, con el aviso', async () => {
    const primera = abrir()
    fireEvent.changeText(await screen.findByLabelText('Monto', {}, ESPERA), '2.500')
    await waitFor(() => expect(opciones()).toMatchObject({ hayDatos: true, ruta: '/(tabs)/cuentas/cobro' }), ESPERA)
    opciones().borrador.guardar()
    expect(guardado()!.f.monto).toBe('2.500')
    primera.unmount()

    abrir()
    expect(await screen.findByText('Retomaste el cobro que dejaste.', {}, ESPERA)).toBeTruthy()
    expect((await screen.findByLabelText('Monto', {}, ESPERA)).props.value).toBe('2.500')
  })

  it('Descartar (diálogo o aviso) borra lo guardado', async () => {
    guardarBorrador('cobro:c1', { f: { ...formCobroVacio(), monto: '300' }, objetivo: null, paso: 2 })
    abrir()
    await userEvent.press(await screen.findByRole('button', { name: 'Descartar el cobro' }, ESPERA))
    expect(guardado()).toBeUndefined()
    fireEvent.changeText(await screen.findByLabelText('Monto', {}, ESPERA), '5')
    await waitFor(() => expect(opciones().hayDatos).toBe(true), ESPERA)
    opciones().borrador.descartar()
    expect(guardado()).toBeUndefined()
  })

  it('el resumen del aviso de salida: el cliente, el medio, el monto y desde dónde se retoma', async () => {
    guardarBorrador('cobro:c1', { f: { ...formCobroVacio(), monto: '300', medioPagoId: 'm-tr' }, objetivo: null, paso: 2 })
    abrir()
    await screen.findByLabelText('Monto', {}, ESPERA)
    await waitFor(() => expect(opciones().borrador.resumen()).toMatchObject({ detalle: 'Transferencia' }), ESPERA)
    expect(opciones().borrador.resumen()).toMatchObject({ etiqueta: 'Cobro', monto: 300, retomaEn: 'Cuentas' })
    expect(opciones().borrador.resumen().principal).toBeTruthy()
  })
})
