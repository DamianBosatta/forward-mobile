import React from 'react'
import { act, render, screen } from '@testing-library/react-native'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { descartarAccion, encolarAccion, leerCola, quitarDeCola, type DatosAccion } from '../../cola/colaConsola'
import { enviarPendientesConsola } from '../../cola/enviarConsola'
import { AvisadoVentas } from '../AvisadoVentas'
import { EntregaLista } from '../EntregaLista'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (url: string, body?: unknown) => mockPost(url, body) },
}))

const USUARIO = 'u1'
const PARADA = { id: 'p1', clienteNombre: 'Abel', direccion: 'Tarantino 1898' } as never
const entrega = (clave: string): DatosAccion => ({
  tipo: 'entrega', clave, hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Abel',
  cuerpo: { claveIdempotencia: clave, nombreReceptor: 'Abel' }, cobrado: 1000, conDevolucion: false,
} as DatosAccion)

const pintar = (claveCola?: string | null) =>
  render(
    <EntregaLista parada={PARADA} cobrado={1000} piezas={2} hechas={1} total={2} siguiente={null} onSiguiente={jest.fn()} onCerrar={jest.fn()} onTermine={jest.fn()} claveCola={claveCola} />,
  )

beforeEach(() => {
  conTema('light')
  useAuthStore.setState({ user: { id: USUARIO } } as never)
  mockPost.mockReset()
  for (const a of leerCola(USUARIO)) quitarDeCola(USUARIO, a.clave)
})

// F702: el aviso de la entrega guardada cambia según dónde está en la cola.
describe('EntregaLista: aviso de la entrega guardada (F702)', () => {
  it('mientras espera en la cola dice que está guardada en el teléfono', () => {
    encolarAccion(USUARIO, entrega('k-1'), 1000)
    pintar('k-1')
    expect(screen.getByText('Entrega guardada en el teléfono. Se manda sola cuando haya señal.')).toBeTruthy()
  })

  it('cuando la cola la manda, pasa a "enviada"', async () => {
    encolarAccion(USUARIO, entrega('k-1'), 1000)
    pintar('k-1')
    mockPost.mockResolvedValue({})
    await act(async () => { await enviarPendientesConsola(USUARIO) })
    expect(screen.getByText('Entrega enviada.')).toBeTruthy()
    expect(screen.queryByText(/guardada en el teléfono/)).toBeNull()
  })

  it('si el servidor la rechaza, dice que hay que revisarla (no que se mandó)', async () => {
    encolarAccion(USUARIO, entrega('k-1'), 1000)
    pintar('k-1')
    mockPost.mockRejectedValue(new ApiError(409, 'La parada ya no admite cambios.', []))
    await act(async () => { await enviarPendientesConsola(USUARIO) })
    expect(screen.getByText('El servidor no la aceptó. Revisala en las acciones sin mandar.')).toBeTruthy()
    expect(screen.queryByText('Entrega enviada.')).toBeNull()
  })

  it('si el chofer la descarta después de revisarla, dice que no se mandó', async () => {
    encolarAccion(USUARIO, entrega('k-1'), 1000)
    pintar('k-1')
    mockPost.mockRejectedValue(new ApiError(409, 'La parada ya no admite cambios.', []))
    await act(async () => { await enviarPendientesConsola(USUARIO) })
    act(() => { descartarAccion(USUARIO, 'k-1') })
    expect(screen.getByText('Entrega descartada: no se mandó.')).toBeTruthy()
  })

  it('sin clave de cola (se mandó con señal) no muestra ningún aviso', () => {
    pintar(null)
    expect(screen.queryByText(/Entrega (guardada|enviada|descartada)/)).toBeNull()
    expect(screen.queryByText(/El servidor no la aceptó/)).toBeNull()
  })
})

describe('AvisadoVentas: aviso guardado (F702)', () => {
  const aviso = (clave: string | null) => render(<AvisadoVentas claveCola={clave} siguiente={null} onSiguiente={jest.fn()} onCerrar={jest.fn()} onTermine={jest.fn()} />)

  it('en la cola dice que está en el teléfono; al mandarse, que ya se mandó', async () => {
    encolarAccion(USUARIO, entrega('k-1'), 1000)
    aviso('k-1')
    expect(screen.getByText('Quedó guardado en el teléfono. Se manda solo cuando haya señal.')).toBeTruthy()
    mockPost.mockResolvedValue({})
    await act(async () => { await enviarPendientesConsola(USUARIO) })
    expect(screen.getByText('Ya se mandó.')).toBeTruthy()
  })

  it('sin clave (se mandó con señal) no muestra aviso guardado', () => {
    aviso(null)
    expect(screen.queryByText(/guardado en el teléfono|Ya se mandó/)).toBeNull()
  })
})
