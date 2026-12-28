/** Sin la hoja de borrador montada, las preguntas de salida salen en la ventana de la app (inventario, filas 1 y 2). */
import React from 'react'
import { Alert } from 'react-native'
import { act, render } from '@testing-library/react-native'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import {
  ERROR_AL_DESCARTAR_BORRADOR, ERROR_AL_GUARDAR_BORRADOR, MENSAJE_GUARDAR_ANTES_DE_SALIR, TITULO_GUARDAR_ANTES_DE_SALIR,
  preguntarGuardarAntesDeSalir,
} from '../salidaConTrabajo'

const acciones = () => ({ guardar: jest.fn(), descartar: jest.fn() })
const asentar = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })

/** Pide la salida y anota cada vez que se resuelve. */
function pedir(a: ReturnType<typeof acciones>) {
  const sale = jest.fn()
  act(() => { void preguntarGuardarAntesDeSalir(a).then(sale) })
  return sale
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('guardar antes de salir en Android', () => {
  enPlataforma('android')

  const abrir = () => {
    render(<AnfitrionDeAvisos />)
    const a = acciones()
    return { a, sale: pedir(a) }
  }

  it('muestra la pregunta en la ventana de la app con sus tres botones', () => {
    abrir()
    expect(ventana().getByText(TITULO_GUARDAR_ANTES_DE_SALIR)).toBeTruthy()
    expect(ventana().getByText(MENSAJE_GUARDAR_ANTES_DE_SALIR)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Guardar', 'Seguir editando'])
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it.each([
    ['Seguir editando', false, 0, 0],
    ['Descartar', true, 0, 1],
    ['Guardar', true, 1, 0],
  ] as const)('«%s» resuelve %s, con %i guardado y %i descarte', async (boton, resultado, guardados, descartes) => {
    const { a, sale } = abrir()
    tocarBoton(boton)
    await asentar()
    pasarPausa()
    expect(sale.mock.calls).toEqual([[resultado]])
    expect(a.guardar).toHaveBeenCalledTimes(guardados)
    expect(a.descartar).toHaveBeenCalledTimes(descartes)
    expect(botonesDelAviso()).toEqual([])
  })

  it('el atrás de Android cierra, resuelve que se queda y no corre ningún botón', async () => {
    const { a, sale } = abrir()
    atrasDeAndroid()
    await asentar()
    pasarPausa()
    expect(sale.mock.calls).toEqual([[false]])
    expect(a.guardar).not.toHaveBeenCalled()
    expect(a.descartar).not.toHaveBeenCalled()
    expect(botonesDelAviso()).toEqual([])
  })

  it('pedida dos veces seguidas hay una sola ventana: la primera se queda y la última sigue esperando', async () => {
    render(<AnfitrionDeAvisos />)
    const [a, b] = [acciones(), acciones()]
    const [primera, ultima] = [pedir(a), pedir(b)]
    await asentar()
    expect(ventana().getAllByText(TITULO_GUARDAR_ANTES_DE_SALIR)).toHaveLength(1)
    expect(primera.mock.calls).toEqual([[false]])
    expect(ultima).not.toHaveBeenCalled()
    tocarBoton('Guardar')
    await asentar()
    pasarPausa()
    expect(primera.mock.calls).toEqual([[false]])
    expect(ultima.mock.calls).toEqual([[true]])
    expect(a.guardar).not.toHaveBeenCalled()
    expect(b.guardar).toHaveBeenCalledTimes(1)
    expect(botonesDelAviso()).toEqual([])
  })

  it.each([
    ['Guardar', 'guardar', ERROR_AL_GUARDAR_BORRADOR],
    ['Descartar', 'descartar', ERROR_AL_DESCARTAR_BORRADOR],
  ] as const)('si falla «%s», lo dice en la ventana y la pantalla se queda', async (boton, accion, mensaje) => {
    render(<AnfitrionDeAvisos />)
    const a = acciones()
    a[accion].mockRejectedValue(new Error('sin señal'))
    const sale = pedir(a)
    tocarBoton(boton)
    await asentar()
    pasarPausa()
    expect(sale.mock.calls).toEqual([[false]])
    expect(ventana().getByText('No se pudo')).toBeTruthy()
    expect(ventana().getByText(mensaje)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['OK'])
    // No es `cancelable`: el atrás no la cierra.
    atrasDeAndroid()
    expect(ventana().getByText('No se pudo')).toBeTruthy()
    tocarBoton('OK')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(a[accion]).toHaveBeenCalledTimes(1)
    expect(sale).toHaveBeenCalledTimes(1)
    expect(Alert.alert).not.toHaveBeenCalled()
  })
})

describe('guardar antes de salir en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos, sin ventana de la app', async () => {
    render(<AnfitrionDeAvisos />)
    const a = acciones()
    a.guardar.mockRejectedValue(new Error('x'))
    pedir(a)
    const alerta = Alert.alert as jest.Mock
    expect(alerta.mock.calls).toEqual([[
      TITULO_GUARDAR_ANTES_DE_SALIR,
      MENSAJE_GUARDAR_ANTES_DE_SALIR,
      [
        { text: 'Seguir editando', style: 'cancel', onPress: expect.any(Function) },
        { text: 'Descartar', style: 'destructive', onPress: expect.any(Function) },
        { text: 'Guardar', onPress: expect.any(Function) },
      ],
      { cancelable: true, onDismiss: expect.any(Function) },
    ]])
    await act(async () => { await alerta.mock.calls[0][2][2].onPress() })
    expect(alerta.mock.calls[1]).toEqual(['No se pudo', ERROR_AL_GUARDAR_BORRADOR])
    expect(botonesDelAviso()).toEqual([])
  })
})
