/** «No se pudo compartir el pedido» sale en la ventana de la app (inventario, fila 4). */
import React from 'react'
import { Alert } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { BotonCompartirPedido } from '../components/BotonCompartirPedido'

const mockShare = jest.fn()
jest.mock('@/features/pedidos/lib/sharePdf', () => ({ sharePdf: (...a: unknown[]) => mockShare(...a) }))

const TITULO = 'No se pudo compartir el pedido'
const MENSAJE = 'La descarga tardó demasiado. Probá de nuevo.'
const asentar = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })

async function compartir() {
  render(<AnfitrionDeAvisos><BotonCompartirPedido compra={{ id: 'c1', numero: 12, estado: 'Confirmado' }} /></AnfitrionDeAvisos>)
  fireEvent.press(screen.getByRole('button', { name: 'Compartir nota de pedido (PDF)' }))
  await asentar()
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockShare.mockReset().mockResolvedValue({ ok: false, reason: 'network', message: MENSAJE })
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('compartir el pedido en Android', () => {
  enPlataforma('android')

  it('avisa en la ventana de la app; el atrás no la cierra y «OK» solo la cierra', async () => {
    await compartir()
    expect(ventana().getByText(TITULO)).toBeTruthy()
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['OK'])
    expect(Alert.alert).not.toHaveBeenCalled()
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['OK'])
    tocarBoton('OK')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(mockShare).toHaveBeenCalledTimes(1)
  })
})

describe('compartir el pedido en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos, sin ventana de la app', async () => {
    await compartir()
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([[TITULO, MENSAJE]])
    expect(botonesDelAviso()).toEqual([])
  })
})
