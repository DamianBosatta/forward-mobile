/** «Salir sin guardar» sale en la ventana de la app (inventario, fila 3). */
import { Alert } from 'react-native'
import { act, renderHook } from '@testing-library/react-native'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'

type Bloqueo = (o: { data: { action: unknown }; repeat: () => void }) => void
let mockPrevenir = false
let mockAlBloquear: Bloqueo
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevenir: boolean, cb: Bloqueo) => { mockPrevenir = prevenir; mockAlBloquear = cb; return jest.fn() },
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
}))
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }))
jest.unmock('@/core/hooks/useCambiosSinGuardar')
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

  it('pedida dos veces seguidas hay una sola ventana y se repite una sola salida, la primera', () => {
    const [primera, segunda] = salirConCambios(2)
    expect(ventana().getAllByText(TITULO_SALIR_SIN_GUARDAR)).toHaveLength(1)
    tocarBoton('Salir')
    pasarPausa()
    expect(primera).toHaveBeenCalledTimes(1)
    expect(segunda).not.toHaveBeenCalled()
    expect(botonesDelAviso()).toEqual([])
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
