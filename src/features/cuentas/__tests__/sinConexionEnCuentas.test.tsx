import React from 'react'
import { act, render, screen } from '@testing-library/react-native'
import { QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { crearQueryClient } from '@/core/query/queryClient'
import { conPermisos } from '@/features/clientes/__testing__/ayuda'
import { CajaDelCobroInline } from '../components/CajaDelCobroInline'
import { CuentaCorrienteCliente } from '../components/CuentaCorrienteCliente'
import { ElegirComprobantes } from '../components/ElegirComprobantes'
import { RegistrarCobro } from '../components/RegistrarCobro'
import type { CajaDelCobro } from '../api/cobros'

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn(), addListener: () => () => {} }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))

const MENSAJE = 'Sin conexión. Revisá tu red e intentá de nuevo.'
let qc: ReturnType<typeof crearQueryClient>
const pintar = (ui: React.ReactElement) => render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)

/** Sin red y sin nada guardado la consulta queda en pausa, sin error: la causa es la red, no el servidor ni una cuenta vacía. */
describe('cuentas sin red y sin nada guardado: dice "Sin conexión" (S11)', () => {
  beforeEach(() => {
    qc = crearQueryClient({ retry: false })
    conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_CLIENTES', canRead: true }, { module: 'MOD_PAGOS', canRead: true, canCreate: true }])
    onlineManager.setOnline(false)
  })
  afterEach(() => { act(() => { onlineManager.setOnline(true) }) })

  it('la cuenta corriente no se abre', () => {
    pintar(<CuentaCorrienteCliente socioId="c1" />)
    expect(screen.getByText(MENSAJE)).toBeTruthy()
    expect(screen.queryByText('No se pudo abrir la cuenta.')).toBeNull()
  })

  it('el cliente está guardado pero no su saldo ni sus movimientos: no dice que la cuenta no tiene movimientos', () => {
    qc.setQueryData(['socios', 'detail', 'c1'], { id: 'c1', razonSocial: 'Almacén', tipo: 'Cliente', puedeVerCuentaCorriente: true })
    pintar(<CuentaCorrienteCliente socioId="c1" />)
    expect(screen.getAllByText(MENSAJE)).toHaveLength(2)
    expect(screen.queryByText('No hay movimientos en esta cuenta.')).toBeNull()
  })

  it('registrar un cobro', () => {
    pintar(<RegistrarCobro socioId="c1" onVolver={jest.fn()} />)
    expect(screen.getByText(MENSAJE)).toBeTruthy()
  })

  it('elegir comprobantes: no dice que el cliente no debe nada', () => {
    pintar(<ElegirComprobantes socioId="c1" valor={{}} onCambio={jest.fn()} />)
    expect(screen.getByText(MENSAJE)).toBeTruthy()
    expect(screen.queryByText('El cliente no tiene comprobantes pendientes.')).toBeNull()
  })

  it('la caja del cobro', () => {
    const caja = { isLoading: false, isSuccess: false, error: null, data: undefined, fetchStatus: 'paused', refetch: jest.fn() }
    pintar(<CajaDelCobroInline caja={{ depositoId: 'd1', nombre: 'Central', caja } as unknown as CajaDelCobro} />)
    expect(screen.getByText(MENSAJE)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
})
