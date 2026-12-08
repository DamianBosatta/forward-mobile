import React from 'react'
import { Alert, BackHandler } from 'react-native'
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { CobroEnPasos } from '../CobroEnPasos'
import { api } from '@/core/api/client'
import { storage } from '@/core/utils/storage'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { cajaActivaDe, estadoDeCuenta, fichaConCuentas } from '../../__testing__/servidor'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { registrarAnfitrionDeAviso, type PedidoDeAviso } from '@/core/borradores/salidaConTrabajo'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { formCobroVacio } from '../../lib/lineasCobro'

// El atrás de Android y la flecha de la barra pasan por el hook real (S2): acá se prueba la regla de salida del cobro y del pago.
jest.unmock('@/core/hooks/useCambiosSinGuardar')
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: () => jest.fn(),
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(() => {
    let limpiar = cb()
    const volver = () => { limpiar?.(); limpiar = cb() }
    mockEnfocables.add(volver)
    return () => { mockEnfocables.delete(volver); limpiar?.() }
  }, [cb]),
}))
const mockEnfocables = new Set<() => void>()
/** Pierde y recupera el foco sin desmontar: la pantalla del cajón vuelve a abrirse con la misma instancia. */
const reenfocar = () => act(() => { [...mockEnfocables].forEach((f) => f()) })
const mockBack = jest.fn()
jest.mock('expo-router', () => ({ router: { back: (...a: unknown[]) => mockBack(...a) } }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn(), postConSobre: jest.fn() },
  API_URL: '',
}))

const get = api.get as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(20_000)
const MEDIOS = [
  { id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true },
  { id: 'm-ef', nombre: 'Efectivo', requiereCaja: true, esCheque: false, activo: true },
]
const SALIR = '¿Querés guardar antes de salir?'

let oyentes: Array<() => boolean> = []
let alerta: jest.SpyInstance
/** El atrás de Android: manda el último oyente que lo atiende, como el sistema. */
const atrasDeAndroid = () => act(() => { [...oyentes].reverse().some((f) => f()) })
const titulos = () => alerta.mock.calls.map((c) => c[0])
const botones = () => Object.fromEntries(alerta.mock.calls[0][2]!.map((b: { text: string }) => [b.text, b])) as Record<string, { onPress: () => void }>
const flecha = () => userEvent.press(screen.getByRole('button', { name: 'Volver' }))
const presionar = async (nombre: string | RegExp) => userEvent.press(await screen.findByRole('button', { name: nombre }, ESPERA))
async function cargarTransferencia(monto: string) {
  await presionar('Continuar a medios')
  await presionar('Agregar un medio')
  await userEvent.press(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA))
  fireEvent.changeText(screen.getByLabelText('Monto'), monto)
  await presionar('Agregar este medio')
}
const guardado = (clave: string) => leerBorrador<{ f: { monto: string } }>(clave)?.valor
const conDatos = (paso: 2 | 3) => ({ f: { ...formCobroVacio(), monto: '500', medioPagoId: 'm-tr' }, objetivo: null, paso })

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  oyentes = []
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, f) => { const g = f as () => boolean; oyentes.push(g); return { remove: () => { oyentes = oyentes.filter((x) => x !== g) } } })
  alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [] } as never })
  conPermisos([{ module: 'MOD_PAGOS', canRead: true, canCreate: true }])
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/gastos/medios-pago') return MEDIOS
    if (url.startsWith('/api/v1/Cajas/activa')) return cajaActivaDe(url)
    if (url.startsWith('/api/v1/deudas/socios/')) return []
    if (url.endsWith('/estado-cuenta')) return estadoDeCuenta()
    return fichaConCuentas()
  })
})
afterEach(() => jest.restoreAllMocks())

describe.each([
  ['cliente', 'cobro:c1', 'cobro:ultimo'],
  ['proveedor', 'pago:c1', 'pago:ultimo'],
] as const)('salir del %s en pasos: una sola regla para el atrás de Android y la flecha (S2)', (contraparte, clave, claveUltimo) => {
  // Con el cliente (o proveedor) de antemano el primer paso es el 2.
  const conSocio = (onVolver = jest.fn()) => ({ onVolver, ...renderConQuery(<CobroEnPasos socioId="c1" contraparte={contraparte} onVolver={onVolver} />) })
  // Sin cliente de antemano, lo que quedó a medias se retoma en su paso y el primero es el 1.
  const sinSocio = (paso: 2 | 3, onVolver = jest.fn()) => {
    guardarBorrador(clave, conDatos(paso))
    guardarBorrador(claveUltimo, { socioId: 'c1' })
    return { onVolver, ...renderConQuery(<CobroEnPasos contraparte={contraparte} onVolver={onVolver} />) }
  }

  it('regla 1: en el paso 3 el atrás de Android y la flecha van un paso atrás, sin preguntar', async () => {
    const { onVolver } = conSocio()
    await cargarTransferencia('1.000')
    await screen.findByText('Paso 3 de 4', {}, ESPERA)
    atrasDeAndroid()
    expect(await screen.findByText('Paso 2 de 4', {}, ESPERA)).toBeTruthy()
    await presionar('Continuar a medios')
    await screen.findByText('Paso 3 de 4', {}, ESPERA)
    await flecha()
    expect(await screen.findByText('Paso 2 de 4', {}, ESPERA)).toBeTruthy()
    expect(titulos()).toEqual([])
    expect(onVolver).not.toHaveBeenCalled()
  })

  it('regla 1: en el paso 3 sin datos cargados el atrás de Android también va al paso 2', async () => {
    const { onVolver } = conSocio()
    await presionar('Continuar a medios')
    await screen.findByText('Paso 3 de 4', {}, ESPERA)
    atrasDeAndroid()
    expect(await screen.findByText('Paso 2 de 4', {}, ESPERA)).toBeTruthy()
    expect(titulos()).toEqual([])
    expect(onVolver).not.toHaveBeenCalled()
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('regla 1: sin cliente de antemano, atrás desde el paso 2 vuelve al paso 1 sin preguntar', async () => {
    const { onVolver } = sinSocio(2)
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    atrasDeAndroid()
    expect(await screen.findByText('Paso 1 de 4', {}, ESPERA)).toBeTruthy()
    expect(titulos()).toEqual([])
    expect(onVolver).not.toHaveBeenCalled()
  })

  it('regla 2: en el primer paso con datos, el atrás de Android pregunta una vez y la flecha también', async () => {
    const { onVolver } = conSocio()
    await cargarTransferencia('1.000')
    await presionar(/^Volver$/)
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    alerta.mockClear()
    await flecha()
    expect(titulos()).toEqual([SALIR])
    expect(onVolver).not.toHaveBeenCalled()
  })

  it('regla 2: sin datos sale sin preguntar', async () => {
    const { onVolver } = conSocio()
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    expect(oyentes.map((f) => f()).some(Boolean)).toBe(false)
    await flecha()
    expect(onVolver).toHaveBeenCalledTimes(1)
    expect(titulos()).toEqual([])
  })

  it('regla 2: en el paso 1 con un borrador de ese cliente, la flecha y el atrás de Android preguntan una vez', async () => {
    const { onVolver } = sinSocio(3)
    await screen.findByText('Paso 3 de 4', {}, ESPERA)
    atrasDeAndroid()
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    await flecha()
    await screen.findByText('Paso 1 de 4', {}, ESPERA)
    expect(titulos()).toEqual([])
    await flecha()
    expect(titulos()).toEqual([SALIR])
    alerta.mockClear()
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    expect(onVolver).not.toHaveBeenCalled()
  })

  it('regla 3: un borrador guardado que se reabrió y no se tocó pregunta al salir', async () => {
    guardarBorrador(clave, conDatos(2))
    const { onVolver } = conSocio()
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    alerta.mockClear()
    await flecha()
    expect(titulos()).toEqual([SALIR])
    expect(onVolver).not.toHaveBeenCalled()
  })

  it('regla 3: guardado desde el paso 1 y vuelto a abrir sin tocar nada (misma pantalla del cajón), vuelve a preguntar', async () => {
    const { onVolver } = sinSocio(2)
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    await flecha()
    await screen.findByText('Paso 1 de 4', {}, ESPERA)
    await flecha()
    expect(titulos()).toEqual([SALIR])
    await act(async () => { botones().Guardar.onPress() })
    await waitFor(() => expect(onVolver).toHaveBeenCalledTimes(1))
    alerta.mockClear()
    onVolver.mockClear()
    reenfocar()
    atrasDeAndroid()
    expect(titulos()).toEqual([SALIR])
    expect(onVolver).not.toHaveBeenCalled()
  })

  it('regla 4: Descartar borra el borrador y lo cargado, sale, y volver a abrir parte vacío', async () => {
    guardarBorrador(clave, conDatos(2))
    const { onVolver } = conSocio()
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    atrasDeAndroid()
    await act(async () => { botones().Descartar.onPress() })
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
    expect(onVolver).not.toHaveBeenCalled()
    expect(guardado(clave)).toBeUndefined()
    // Lo cargado no queda en la pantalla: el formulario sigue ahí pero vacío, y nada se vuelve a guardar.
    await presionar('Continuar a medios')
    await presionar('Agregar un medio')
    expect(screen.queryByRole('button', { name: /^Editar Transferencia/ })).toBeNull()
    await act(async () => { await new Promise((r) => setTimeout(r, 600)) })
    expect(guardado(clave)).toBeUndefined()
  })

  it('regla 4: Descartar en el paso 1 (sin cliente de antemano) borra el borrador y sale', async () => {
    const { onVolver } = sinSocio(2)
    await screen.findByText('Paso 2 de 4', {}, ESPERA)
    await flecha()
    await screen.findByText('Paso 1 de 4', {}, ESPERA)
    await flecha()
    await act(async () => { botones().Descartar.onPress() })
    await waitFor(() => expect(onVolver).toHaveBeenCalledTimes(1))
    expect(guardado(clave)).toBeUndefined()
    expect(leerBorrador(claveUltimo)).toBeNull()
  })

  it('el resumen del aviso: operación, a quién, medios cargados, monto y desde dónde se retoma', async () => {
    let pedido: PedidoDeAviso | undefined
    const soltar = registrarAnfitrionDeAviso((p) => { pedido = p })
    try {
      guardarBorrador(clave, conDatos(2))
      conSocio()
      await screen.findByText('Paso 2 de 4', {}, ESPERA)
      await waitFor(() => expect(get).toHaveBeenCalledWith(expect.stringContaining('/api/v1/gastos/medios-pago')))
      atrasDeAndroid()
      const resumen = pedido?.acciones.resumen?.()
      expect(resumen).toMatchObject({
        etiqueta: contraparte === 'proveedor' ? 'Pago a proveedor' : 'Cobro',
        monto: 500,
        retomaEn: contraparte === 'proveedor' ? 'Pagos' : 'Cuentas',
      })
      expect(resumen?.principal).toBeTruthy()
      expect(resumen?.detalle).toBe('Transferencia')
    } finally { soltar() }
  })
})
