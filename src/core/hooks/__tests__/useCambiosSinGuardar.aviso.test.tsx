/** «Salir sin guardar» sale en la ventana de la app (inventario, fila 3). */
import { Alert } from 'react-native'
import { act, renderHook } from '@testing-library/react-native'
import { AnfitrionDeAvisos, asentar, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'

type Bloqueo = (o: { data: { action: unknown }; repeat: () => void }) => void
let mockPrevenir = false
let mockAlBloquear: Bloqueo
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevenir: boolean, cb: Bloqueo) => { mockPrevenir = prevenir; mockAlBloquear = cb; return jest.fn() },
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
}))
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }))
jest.unmock('@/core/hooks/useCambiosSinGuardar')
import { preguntarGuardarAntesDeSalir, TITULO_GUARDAR_ANTES_DE_SALIR } from '@/core/borradores/salidaConTrabajo'
import { MENSAJE_SALIR_SIN_GUARDAR, TITULO_SALIR_SIN_GUARDAR, useCambiosSinGuardar } from '../useCambiosSinGuardar'

/** Un formulario ya tocado al que le piden salir `veces` seguidas; devuelve el `repeat` de cada pedido. */
function salirConCambios(veces = 1) {
  const { rerender } = renderHook((valor: string) => useCambiosSinGuardar(valor), { initialProps: '', wrapper: AnfitrionDeAvisos })
  rerender('x')
  const repeats = Array.from({ length: veces }, () => jest.fn())
  act(() => { for (const repeat of repeats) mockAlBloquear({ data: { action: {} }, repeat }) })
  return repeats
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('salir sin guardar en Android', () => {
  enPlataforma('android')

  it('pregunta en la ventana de la app con sus dos botones', () => {
    const [repeat] = salirConCambios()
    expect(ventana().getByText(TITULO_SALIR_SIN_GUARDAR)).toBeTruthy()
    expect(ventana().getByText(MENSAJE_SALIR_SIN_GUARDAR)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['Salir', 'Seguir editando'])
    expect(repeat).not.toHaveBeenCalled()
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it('«Seguir editando» cierra sin salir y la pantalla sigue frenando', () => {
    const [repeat] = salirConCambios()
    tocarBoton('Seguir editando')
    pasarPausa()
    expect(botonesDelAviso()).toEqual([])
    expect(repeat).not.toHaveBeenCalled()
    expect(mockPrevenir).toBe(true)
  })

  it('«Salir» deja de frenar y repite la salida una vez', () => {
    const [repeat] = salirConCambios()
    tocarBoton('Salir')
    pasarPausa()
    expect(repeat).toHaveBeenCalledTimes(1)
    expect(mockPrevenir).toBe(false)
    expect(botonesDelAviso()).toEqual([])
  })

  it('el atrás de Android no la cierra ni sale', () => {
    const [repeat] = salirConCambios()
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['Salir', 'Seguir editando'])
    expect(repeat).not.toHaveBeenCalled()
  })

  it('pedida dos veces seguidas hay una sola ventana y se repite una sola salida, la última', () => {
    const [primera, segunda] = salirConCambios(2)
    expect(ventana().getAllByText(TITULO_SALIR_SIN_GUARDAR)).toHaveLength(1)
    tocarBoton('Salir')
    pasarPausa()
    expect(primera).not.toHaveBeenCalled()
    expect(segunda).toHaveBeenCalledTimes(1)
    expect(botonesDelAviso()).toEqual([])
  })

  it('pedida tres veces seguidas, «Salir» repite solo la última y la pantalla deja de frenar', () => {
    const repeats = salirConCambios(3)
    expect(ventana().getAllByText(TITULO_SALIR_SIN_GUARDAR)).toHaveLength(1)
    tocarBoton('Salir')
    pasarPausa()
    expect(repeats.map((f) => f.mock.calls.length)).toEqual([0, 0, 1])
    expect(mockPrevenir).toBe(false)
    expect(botonesDelAviso()).toEqual([])
  })

  it('pedida dos veces, «Seguir editando» no repite ninguna salida y la pantalla sigue frenando', () => {
    const repeats = salirConCambios(2)
    atrasDeAndroid()
    expect(botonesDelAviso()).toEqual(['Salir', 'Seguir editando'])
    tocarBoton('Seguir editando')
    pasarPausa()
    expect(repeats.map((f) => f.mock.calls.length)).toEqual([0, 0])
    expect(mockPrevenir).toBe(true)
    expect(botonesDelAviso()).toEqual([])
  })

  it.each([
    ['Guardar', [false, true], [0, 1], [0, 0]],
    ['Descartar', [false, true], [0, 0], [0, 1]],
    ['Seguir editando', [false, false], [0, 0], [0, 0]],
    ['atrás', [false, false], [0, 0], [0, 0]],
  ])('con borrador, preguntada dos veces y después %s: las dos promesas se resuelven una vez y la reemplazada no guarda ni descarta', async (boton, salen, guardan, descartan) => {
    renderHook(() => null, { wrapper: AnfitrionDeAvisos })
    const a = [0, 1].map(() => ({ guardar: jest.fn(), descartar: jest.fn() }))
    const sale = [jest.fn(), jest.fn()]
    act(() => { a.forEach((x, i) => { void preguntarGuardarAntesDeSalir(x).then(sale[i]) }) })
    await asentar()
    expect(sale.map((f) => f.mock.calls)).toEqual([[[false]], []])
    expect(ventana().getAllByText(TITULO_GUARDAR_ANTES_DE_SALIR)).toHaveLength(1)
    if (boton === 'atrás') atrasDeAndroid()
    else tocarBoton(boton)
    await asentar()
    pasarPausa()
    expect(sale.map((f) => f.mock.calls)).toEqual(salen.map((x) => [[x]]))
    expect(a.map((x) => x.guardar.mock.calls.length)).toEqual(guardan)
    expect(a.map((x) => x.descartar.mock.calls.length)).toEqual(descartan)
    expect(botonesDelAviso()).toEqual([])
  })

  it('con borrador, dos salidas frenadas y «Guardar»: un solo guardado y repite solo la última', async () => {
    const borrador = { guardar: jest.fn(), descartar: jest.fn() }
    const { rerender } = renderHook((valor: string) => useCambiosSinGuardar(valor, { borrador }), { initialProps: '', wrapper: AnfitrionDeAvisos })
    rerender('x')
    const repeats = [jest.fn(), jest.fn()]
    act(() => { for (const repeat of repeats) mockAlBloquear({ data: { action: {} }, repeat }) })
    tocarBoton('Guardar')
    await asentar()
    pasarPausa()
    expect(borrador.guardar).toHaveBeenCalledTimes(1)
    expect(borrador.descartar).not.toHaveBeenCalled()
    expect(repeats.map((f) => f.mock.calls.length)).toEqual([0, 1])
    expect(mockPrevenir).toBe(false)
  })
})

describe('salir sin guardar desde una ventana que la navegación no ve', () => {
  enPlataforma('android')

  /** Un formulario ya tocado al que se le pide salir con `atras`, como la flecha de una `Modal`. */
  function atrasConCambios(opciones?: { enVentana: boolean }) {
    const alSalir = jest.fn()
    const { result, rerender } = renderHook((valor: string) => useCambiosSinGuardar(valor, opciones), { initialProps: '', wrapper: AnfitrionDeAvisos })
    rerender('x')
    act(() => { result.current.atras(alSalir) })
    return alSalir
  }

  it('con `enVentana`, `atras` pregunta y «Salir» deja de frenar y sale una vez', () => {
    const alSalir = atrasConCambios({ enVentana: true })
    expect(ventana().getByText(TITULO_SALIR_SIN_GUARDAR)).toBeTruthy()
    expect(ventana().getByText(MENSAJE_SALIR_SIN_GUARDAR)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['Salir', 'Seguir editando'])
    expect(alSalir).not.toHaveBeenCalled()
    tocarBoton('Salir')
    pasarPausa()
    expect(alSalir).toHaveBeenCalledTimes(1)
    expect(mockPrevenir).toBe(false)
  })

  it('sin `enVentana` ni borrador, `atras` sale directo: de preguntar se ocupa la navegación', () => {
    const alSalir = atrasConCambios()
    expect(alSalir).toHaveBeenCalledTimes(1)
    expect(botonesDelAviso()).toEqual([])
    expect(mockPrevenir).toBe(true)
  })
})

describe('salir sin guardar en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos, sin ventana de la app', () => {
    salirConCambios()
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([[
      TITULO_SALIR_SIN_GUARDAR,
      MENSAJE_SALIR_SIN_GUARDAR,
      [
        { text: 'Seguir editando', style: 'cancel' },
        { text: 'Salir', style: 'destructive', onPress: expect.any(Function) },
      ],
    ]])
    expect(botonesDelAviso()).toEqual([])
  })
})
