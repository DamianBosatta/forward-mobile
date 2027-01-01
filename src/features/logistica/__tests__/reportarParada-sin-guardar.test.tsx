import React from 'react'
import { Alert, Modal } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { AnfitrionDeAvisos, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { MENSAJE_SALIR_SIN_GUARDAR, TITULO_SALIR_SIN_GUARDAR } from '@/core/hooks/useCambiosSinGuardar'
import { MOTIVOS_NO_ENTREGA } from '../consola/hojaDeRuta'
import { ReportarParada, type Resultado } from '../consola/ReportarParada'

/**
 * COD-R3-01: ReportarParada usa el aviso "Salir sin guardar" del resto de los formularios. Es una ventana propia: la
 * navegación no ve su flecha ni su atrás de Android, así que también se prueba que esos dos pregunten.
 */

let mockPrevenir: boolean | null = null
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevenir: boolean) => { mockPrevenir = prevenir; return jest.fn() },
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
}))
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: {
    get: jest.fn(async (url: string) => (url.endsWith('/medios-cobro') ? [{ id: 'm-ef', nombre: 'Efectivo', tipo: 'Efectivo' }] : [])),
    post: jest.fn(),
  },
}))
// El hook real (el setup global lo reemplaza por un doble que no frena nada).
jest.unmock('@/core/hooks/useCambiosSinGuardar')


const parada = { id: 'p1', ventaId: 'v', clienteNombre: 'Marta', direccion: 'Calle 1', telefono: '', cantidadBultos: 1, latitud: 0, longitud: 0, estado: 1, montoTotal: 1000 }

const montar = (enviando = false, resultadoInicial: Resultado = 'noEntregado') => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  conTema('light')
  const onCerrar = jest.fn()
  render(
    <AnfitrionDeAvisos>
      <QueryClientProvider client={qc}>
        <ReportarParada
          hojaDeRutaId="h1" parada={parada as never} numero={1} enviando={enviando} error={null}
          exigeFotoRemito={false} resultadoInicial={resultadoInicial} onCerrar={onCerrar} onConfirmar={jest.fn()}
        />
      </QueryClientProvider>
    </AnfitrionDeAvisos>,
  )
  return onCerrar
}

const elegirMotivo = () => fireEvent.press(screen.getByText(MOTIVOS_NO_ENTREGA[0]))
const flecha = () => fireEvent.press(screen.getByLabelText('Volver'))
/** El atrás de Android sobre la ventana de la parada (la primera `Modal` que dibuja la pantalla). */
const atrasDeLaParada = () => act(() => { screen.UNSAFE_getByType(ReportarParada).findAllByType(Modal)[0].props.onRequestClose() })
const motivoElegido = () => screen.getByRole('radio', { name: new RegExp(MOTIVOS_NO_ENTREGA[0]) })

function esperaElAviso() {
  expect(ventana().getByText(TITULO_SALIR_SIN_GUARDAR)).toBeTruthy()
  expect(ventana().getByText(MENSAJE_SALIR_SIN_GUARDAR)).toBeTruthy()
  expect(botonesDelAviso()).toEqual(['Salir', 'Seguir editando'])
}

describe('ReportarParada: salir sin guardar', () => {
  enPlataforma('android')
  beforeEach(() => {
    mockPrevenir = null
    jest.useFakeTimers()
    jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  })
  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  it('sin cargar nada no frena la salida', () => {
    montar()
    expect(mockPrevenir).toBe(false)
  })

  it('con un motivo elegido frena la salida', () => {
    montar()
    elegirMotivo()
    expect(mockPrevenir).toBe(true)
  })

  it('las observaciones del motivo "Otro" tienen el tope del servidor (500)', () => {
    montar()
    fireEvent.press(screen.getByText('Otro'))
    expect(screen.getByLabelText('Observaciones').props.maxLength).toBe(500)
  })

  it.each([['la flecha', flecha], ['el atrás de Android', atrasDeLaParada]])('con un motivo elegido, %s pregunta y no cierra', (_cual, salir) => {
    const onCerrar = montar()
    elegirMotivo()
    salir()
    esperaElAviso()
    expect(onCerrar).not.toHaveBeenCalled()
  })

  it('«Seguir editando» deja la pantalla con el motivo marcado', () => {
    const onCerrar = montar()
    elegirMotivo()
    flecha()
    tocarBoton('Seguir editando')
    pasarPausa()
    expect(onCerrar).not.toHaveBeenCalled()
    expect(botonesDelAviso()).toEqual([])
    expect(motivoElegido()).toBeChecked()
    expect(mockPrevenir).toBe(true)
  })

  it('«Salir» cierra una sola vez y deja de frenar', () => {
    const onCerrar = montar()
    elegirMotivo()
    flecha()
    tocarBoton('Salir')
    pasarPausa()
    expect(onCerrar).toHaveBeenCalledTimes(1)
    expect(botonesDelAviso()).toEqual([])
    expect(mockPrevenir).toBe(false)
  })

  it.each([['la flecha', flecha], ['el atrás de Android', atrasDeLaParada]])('%s dos veces seguidas deja un solo aviso', (_cual, salir) => {
    montar()
    elegirMotivo()
    salir()
    salir()
    expect(ventana().getAllByText(TITULO_SALIR_SIN_GUARDAR)).toHaveLength(1)
  })

  it('después de «Salir», la parada se abre limpia y vuelve a preguntar', () => {
    const onCerrar = montar()
    elegirMotivo()
    flecha()
    tocarBoton('Salir')
    pasarPausa()
    // La consola la desmonta al cerrar y la monta de nuevo al reabrir.
    screen.unmount()
    const otraVez = montar()
    expect(motivoElegido()).not.toBeChecked()
    elegirMotivo()
    flecha()
    esperaElAviso()
    expect(onCerrar).toHaveBeenCalledTimes(1)
    expect(otraVez).not.toHaveBeenCalled()
  })

  it.each([
    ['sin nada marcado', false, false],
    ['mientras se envía', true, true],
  ])('%s, la flecha y el atrás de Android cierran sin preguntar', (_cual, enviando, marcar) => {
    const onCerrar = montar(enviando)
    if (marcar) elegirMotivo()
    flecha()
    atrasDeLaParada()
    expect(onCerrar).toHaveBeenCalledTimes(2)
    expect(botonesDelAviso()).toEqual([])
  })

  it('«Entregué todo» con un cobro cargado pregunta desde el primer paso', async () => {
    const onCerrar = montar(false, 'entregado')
    fireEvent.press(screen.getByLabelText('No'))
    await act(async () => { await jest.advanceTimersByTimeAsync(50) })
    fireEvent.press(screen.getByLabelText('Efectivo'))
    flecha()
    // Volver del cobro es un paso adentro de la pantalla: no pregunta.
    expect(botonesDelAviso()).toEqual([])
    flecha()
    esperaElAviso()
    expect(onCerrar).not.toHaveBeenCalled()
    tocarBoton('Salir')
    pasarPausa()
    expect(onCerrar).toHaveBeenCalledTimes(1)
  })
})
