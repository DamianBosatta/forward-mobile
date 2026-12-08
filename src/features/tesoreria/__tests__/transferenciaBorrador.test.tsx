import React from 'react'
import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { CLAVE_BORRADOR_TRANSFERENCIA, Transferencia } from '../components/Transferencia'
import { api } from '@/core/api/client'
import { storage } from '@/core/utils/storage'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'

jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn() },
  API_URL: '',
}))

const get = api.get as jest.Mock
const post = api.post as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(20_000)
const cuenta = (id: string, nombre: string) => ({ id, nombre, saldoActual: 1000, esPrincipal: false, activo: true, esCuentaCajaEfectivo: false, esCuentaCarteraCheques: false, puedeVerMovimientos: true })
const opciones = () => (useCambiosSinGuardar as jest.Mock).mock.calls.at(-1)![1]
const guardado = () => leerBorrador<{ monto: string; tipoId: string | null }>(CLAVE_BORRADOR_TRANSFERENCIA)?.valor

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }, { module: 'MOD_CC', canRead: true }])
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/movimientos-internos/tipos') return [{ id: 't-tr', nombre: 'Transferencia', activo: true }]
    if (url.startsWith('/api/v1/cuentas-corrientes/propias')) return [cuenta('caja', 'Caja de Emanuel'), cuenta('gal', 'Banco Galicia')]
    throw new Error(`sin respuesta para ${url}`)
  })
  post.mockResolvedValue('mi1')
})

describe.each(['light', 'dark'])('transferencia con borrador (%s) (S1, S2)', () => {
  const abrir = () => renderConQuery(<Transferencia onListo={jest.fn()} />)

  it('sin datos cargados sale sin el aviso', async () => {
    abrir()
    await screen.findByLabelText('Monto', {}, ESPERA)
    expect(opciones()).toMatchObject({ hayDatos: false })
  })

  it('con datos: guarda, y al volver el monto y el tipo están, con el aviso', async () => {
    const primera = abrir()
    fireEvent.changeText(await screen.findByLabelText('Monto', {}, ESPERA), '1.500')
    await userEvent.press(await screen.findByRole('radio', { name: /Transferencia/ }, ESPERA))
    await waitFor(() => expect(opciones()).toMatchObject({ hayDatos: true, ruta: '/(tabs)/tesoreria/transferencia' }), ESPERA)
    opciones().borrador.guardar()
    expect(guardado()).toMatchObject({ monto: '1.500', tipoId: 't-tr' })
    primera.unmount()

    abrir()
    expect(await screen.findByText('Retomaste la transferencia que dejaste.', {}, ESPERA)).toBeTruthy()
    expect((await screen.findByLabelText('Monto', {}, ESPERA)).props.value).toBe('1.500')
  })

  it('descartar (diálogo o aviso) borra lo guardado y vacía el formulario', async () => {
    guardarBorrador(CLAVE_BORRADOR_TRANSFERENCIA, { tipoId: 't-tr', origen: null, destino: null, monto: '900', observaciones: '', operacion: '', retira: '' })
    abrir()
    await userEvent.press(await screen.findByRole('button', { name: 'Descartar la transferencia' }, ESPERA))
    expect(guardado()).toBeUndefined()
    expect((await screen.findByLabelText('Monto', {}, ESPERA)).props.value).toBe('')
    fireEvent.changeText(screen.getByLabelText('Monto'), '7')
    await waitFor(() => expect(opciones().hayDatos).toBe(true), ESPERA)
    opciones().borrador.guardar()
    opciones().borrador.descartar()
    expect(guardado()).toBeUndefined()
  })

  it('una cuenta guardada que ya no existe se saca y se avisa', async () => {
    guardarBorrador(CLAVE_BORRADOR_TRANSFERENCIA, { tipoId: 't-tr', origen: 'vieja', destino: null, monto: '10', observaciones: '', operacion: '', retira: '' })
    abrir()
    expect(await screen.findByText('Sacamos una cuenta que ya no está disponible.', {}, ESPERA)).toBeTruthy()
  })

  it('al registrar el movimiento el borrador se borra', async () => {
    guardarBorrador(CLAVE_BORRADOR_TRANSFERENCIA, { tipoId: 't-tr', origen: 'caja', destino: 'gal', monto: '50', observaciones: '', operacion: '', retira: '' })
    abrir()
    await userEvent.press(await screen.findByRole('button', { name: 'Registrar transferencia' }, ESPERA))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1), ESPERA)
    await waitFor(() => expect(guardado()).toBeUndefined(), ESPERA)
  })

  it('el resumen del aviso de salida: origen → destino por nombre, el monto y desde dónde se retoma', async () => {
    guardarBorrador(CLAVE_BORRADOR_TRANSFERENCIA, { tipoId: 't-tr', origen: 'caja', destino: 'gal', monto: '1.500', observaciones: '', operacion: '', retira: '' })
    abrir()
    await screen.findByLabelText('Monto', {}, ESPERA)
    await waitFor(() => expect(opciones().borrador.resumen()).toMatchObject({ principal: 'Caja de Emanuel → Banco Galicia' }), ESPERA)
    expect(opciones().borrador.resumen()).toEqual({ etiqueta: 'Transferencia', principal: 'Caja de Emanuel → Banco Galicia', monto: 1500, retomaEn: 'Tesorería' })
  })

  it('el resumen sin cuentas ni monto cargados no inventa líneas', async () => {
    guardarBorrador(CLAVE_BORRADOR_TRANSFERENCIA, { tipoId: 't-tr', origen: null, destino: null, monto: '', observaciones: 'x', operacion: '', retira: '' })
    abrir()
    await screen.findByLabelText('Monto', {}, ESPERA)
    expect(opciones().borrador.resumen()).toEqual({ etiqueta: 'Transferencia', principal: undefined, monto: undefined, retomaEn: 'Tesorería' })
  })
})

describe('la flecha de la barra de la transferencia (S2)', () => {
  it('pasa por el aviso de salir del hook y, aprobado, vuelve', async () => {
    const atras = jest.fn((alSalir: () => void) => alSalir())
    ;(useCambiosSinGuardar as jest.Mock).mockReturnValue({ hayCambios: false, soltar: jest.fn(), atras })
    const onVolver = jest.fn()
    renderConQuery(<Transferencia onListo={jest.fn()} onVolver={onVolver} />)
    await userEvent.press(await screen.findByLabelText('Volver', {}, ESPERA))
    expect(atras).toHaveBeenCalledTimes(1)
    expect(onVolver).toHaveBeenCalledTimes(1)
  })

  it('si la persona elige Seguir editando, no vuelve', async () => {
    const atras = jest.fn()
    ;(useCambiosSinGuardar as jest.Mock).mockReturnValue({ hayCambios: false, soltar: jest.fn(), atras })
    const onVolver = jest.fn()
    renderConQuery(<Transferencia onListo={jest.fn()} onVolver={onVolver} />)
    await userEvent.press(await screen.findByLabelText('Volver', {}, ESPERA))
    expect(onVolver).not.toHaveBeenCalled()
  })
})
