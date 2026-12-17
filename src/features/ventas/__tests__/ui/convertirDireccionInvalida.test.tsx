import React from 'react'
import { Alert } from 'react-native'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { ApiError } from '@/core/api/client'
import { AccionesDeVenta } from '../../components/AccionesDeVenta'
import type { AccionesDeVenta as Acciones } from '../../lib/accionesVenta'
import type { VentaDetalleDto } from '@/libs/api-client/types'

const mockPush = jest.fn()
const mockConvertir = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }))
jest.mock('@/libs/api-client/ventas', () => ({
  ...jest.requireActual('@/libs/api-client/ventas'),
  useConvertirPresupuesto: () => ({ mutateAsync: mockConvertir, isPending: false }),
  useAnularVenta: () => ({ mutateAsync: jest.fn(), isPending: false }),
}))
jest.mock('../../hooks/useReabrirPresupuesto', () => ({ useReabrirPresupuesto: () => ({ mutateAsync: jest.fn(), isPending: false }) }))

const venta = { venta: { id: 77, version: 1, tipoOperacion: 'Presupuesto', codigoPedido: 'P-1' } } as unknown as VentaDetalleDto
const acciones = { pasarAPedido: true, anular: { visible: false } } as unknown as Acciones

describe.each(TEMAS)('convert quote with an inactive address (%s)', (tema) => {
  beforeEach(() => { conTema(tema); mockPush.mockReset(); jest.restoreAllMocks() })

  it('shows the server message and offers to pick another address by editing the quote', async () => {
    const mensaje = 'La dirección de entrega no es de este cliente o está dada de baja. Elegí otra.'
    mockConvertir.mockRejectedValue(new ApiError(422, mensaje, undefined, 'VentaDireccionEntregaNoValida'))
    const alerta = jest.spyOn(Alert, 'alert')
    render(<AccionesDeVenta venta={venta} acciones={acciones} onAnulada={jest.fn()} />)
    fireEvent.press(screen.getByRole('button', { name: 'Pasar a pedido' }))
    const confirmar = (alerta.mock.calls[0][2] ?? []).find((b) => b.text === 'Pasar a pedido')
    confirmar?.onPress?.()
    await waitFor(() => expect(alerta).toHaveBeenCalledTimes(2))
    const [titulo, texto, botones] = alerta.mock.calls[1]
    expect(titulo).toBe('No se pudo pasar a pedido')
    expect(texto).toBe(mensaje)
    botones?.find((b) => b.text === 'Elegir otra dirección')?.onPress?.()
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/nueva?editar=77')
  })
})
