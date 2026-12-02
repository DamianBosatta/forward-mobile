import React from 'react'
import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { PagarServicio } from '../components/PagarServicio'
import { api } from '@/core/api/client'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'

/** 9·MF-04: pagar un servicio avisa "Salir sin guardar" si hay datos cargados, como el resto de los formularios. */

jest.mock('@/core/ui/Toast', () => ({ useToast: () => ({ show: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: jest.fn(), post: jest.fn() },
  API_URL: '',
}))
// El hook real (el setup global lo reemplaza por un doble que no frena nada); solo usePreventRemove necesita un navegador.
jest.unmock('@/core/hooks/useCambiosSinGuardar')
let mockPrevenir = false
const mockDesactivar = jest.fn()
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevenir: boolean) => { mockPrevenir = prevenir; return mockDesactivar },
}))

const get = api.get as jest.Mock
const post = api.post as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(15_000)

const liviana = (id: string, nombre: string) => ({ id, nombre, moneda: 'ARS', esPrincipal: false, esCuentaCajaEfectivo: false, esCuentaCarteraCheques: false })

beforeEach(() => {
  jest.clearAllMocks()
  mockPrevenir = false
  conPermisos([
    { module: 'MOD_PAGOS', canRead: true, canCreate: true },
    { module: 'MOD_CC', canRead: true },
    { module: 'CAP_VER_TESORERIA', canRead: true },
  ])
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/gastos/tipos-gasto') return [{ id: 'tg-luz', nombre: 'Luz', activo: true }]
    if (url === '/api/v1/gastos/medios-pago') return [{ id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true }]
    if (url.startsWith('/api/v1/cuentas-corrientes/propias')) return [liviana('gal', 'Banco Galicia')]
    throw new Error(`sin respuesta para ${url}`)
  })
  post.mockResolvedValue({ succeeded: true, data: 'g1' })
})

describe('PagarServicio: salir sin guardar', () => {
  it('sin cargar nada no frena la salida', async () => {
    renderConQuery(<PagarServicio onListo={jest.fn()} />)
    await screen.findByLabelText('Monto', {}, ESPERA)
    expect(mockPrevenir).toBe(false)
  })

  it('con el monto cargado frena la salida', async () => {
    renderConQuery(<PagarServicio onListo={jest.fn()} />)
    fireEvent.changeText(await screen.findByLabelText('Monto', {}, ESPERA), '1.500,50')
    expect(mockPrevenir).toBe(true)
  })

  it('tras pagar suelta el aviso antes de volver, para que la salida no pregunte', async () => {
    const orden: string[] = []
    mockDesactivar.mockImplementation(() => { orden.push('soltar') })
    const onListo = jest.fn(() => { orden.push('volver') })
    renderConQuery(<PagarServicio onListo={onListo} />)
    fireEvent.changeText(await screen.findByLabelText('Monto', {}, ESPERA), '1.500,50')
    await userEvent.press(await screen.findByRole('radio', { name: 'Luz' }, ESPERA))
    await userEvent.press(await screen.findByRole('radio', { name: 'Transferencia' }, ESPERA))
    await userEvent.press(await screen.findByRole('radio', { name: /^Banco Galicia/ }, ESPERA))
    await userEvent.press(screen.getByRole('button', { name: 'Pagar un servicio' }))
    await waitFor(() => expect(onListo).toHaveBeenCalled(), ESPERA)
    expect(orden).toEqual(['soltar', 'volver'])
  })
})
