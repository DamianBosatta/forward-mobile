import React, { StrictMode, useEffect } from 'react'
import fs from 'fs'
import path from 'path'
import { AccessibilityInfo, Alert, Modal, Platform, StyleSheet, Text } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { avisar } from '@/core/avisos/avisar'
import { enPlataforma, pasarPausa } from '@/core/avisos/testing/avisosEnPrueba'
import { logger } from '@/core/utils/logger'
import { maxFontScale, themeColors, useThemeStore } from '@/libs/theme'
import { AvisoDeAppHost } from '../fw/AvisoDeApp'
import { Button } from '../fw/Button'

let mockAncho = 390
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockAncho, height: 700, scale: 2, fontScale: 1 }),
}))

const disparar = (...args: Parameters<typeof avisar>) => act(() => { avisar(...args) })
const tocar = (texto: string) => fireEvent.press(screen.getByRole('button', { name: texto }))
const botones = () => screen.queryAllByRole('button').map((b) => b.props.accessibilityLabel)
/** El `onPress` ya dibujado de un botón: guardado, es el de un toque que llega tarde. */
const onPressDe = (texto: string) => screen.UNSAFE_getAllByType(Button).find((b) => b.props.label === texto)!.props.onPress as () => void
const atras = () => act(() => { screen.UNSAFE_getByType(Modal).props.onRequestClose() })

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {})
  jest.spyOn(logger, 'error').mockImplementation(() => {})
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe.each([['light', 390], ['dark', 390], ['light', 1024], ['dark', 1024]] as const)('avisar con el anfitrión montado (%s, %i)', (modo, ancho) => {
  enPlataforma('android')
  beforeEach(() => {
    mockAncho = ancho
    useThemeStore.setState({ mode: modo })
    render(<AvisoDeAppHost />)
  })
  afterAll(() => useThemeStore.setState({ mode: 'system' }))

  it('regla 1: muestra título y mensaje en la ventana de la app, sin usar el aviso nativo', () => {
    disparar('Venta anulada', 'El pedido 12 quedó anulado.')
    expect(screen.getByText('Venta anulada')).toBeTruthy()
    expect(screen.getByText('El pedido 12 quedó anulado.')).toBeTruthy()
    expect(StyleSheet.flatten(screen.getByText('Venta anulada').props.style).color).toBe(themeColors[modo].text)
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it.each([undefined, []])('regla 2: sin botones (%p) hay un «OK» que solo cierra', (sinBotones) => {
    disparar('Agendado', 'Quedó en tu calendario.', sinBotones)
    expect(botones()).toEqual(['OK'])
    tocar('OK')
    expect(screen.queryByText('Agendado')).toBeNull()
  })

  it('regla 3: un botón', () => {
    disparar('Listo', undefined, [{ text: 'Entendido' }])
    expect(botones()).toEqual(['Entendido'])
  })

  it('regla 3: dos botones apilados, el destructivo arriba y cancelar abajo', () => {
    disparar('¿Descartar?', undefined, [{ text: 'Volver', style: 'cancel' }, { text: 'Descartar', style: 'destructive' }])
    expect(botones()).toEqual(['Descartar', 'Volver'])
  })

  it('regla 3: tres botones; destructivo, principal y cancelar, cada uno con su estilo', () => {
    const c = themeColors[modo]
    disparar('¿Guardar?', undefined, [{ text: 'Seguir editando', style: 'cancel' }, { text: 'Descartar', style: 'destructive' }, { text: 'Guardar' }])
    expect(botones()).toEqual(['Descartar', 'Guardar', 'Seguir editando'])
    const fondo = (name: string) => StyleSheet.flatten(screen.getByRole('button', { name }).props.style).backgroundColor
    expect(fondo('Descartar')).toBe(c.dangerStrong)
    expect(fondo('Guardar')).toBe(c.primaryBg)
    expect(fondo('Seguir editando')).toBe(c.surfaceAlt)
  })

  it('regla 3: dos principales conservan el orden en que se pasaron', () => {
    disparar('Retomar', undefined, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Como presupuesto' }, { text: 'Como pedido' }])
    expect(botones()).toEqual(['Como presupuesto', 'Como pedido', 'Cancelar'])
  })

  it('regla 4: tocar un botón cierra y corre lo suyo una sola vez, aun con un segundo toque', () => {
    const convertir = jest.fn()
    const cancelar = jest.fn()
    disparar('¿Convertir?', undefined, [{ text: 'Cancelar', style: 'cancel', onPress: cancelar }, { text: 'Convertir', onPress: convertir }])
    const [si, no] = ['Convertir', 'Cancelar'].map(onPressDe)
    act(() => { si(); si(); no() })
    expect(convertir).toHaveBeenCalledTimes(1)
    expect(cancelar).not.toHaveBeenCalled()
    expect(screen.queryByText('¿Convertir?')).toBeNull()
  })

  it('regla 5: sin `cancelable`, el atrás de Android no cierra ni corre ningún botón', () => {
    const onPress = jest.fn()
    disparar('¿Anular?', undefined, [{ text: 'Cancelar', style: 'cancel', onPress }])
    atras()
    expect(screen.getByText('¿Anular?')).toBeTruthy()
    expect(onPress).not.toHaveBeenCalled()
  })

  it('regla 5: con `cancelable`, el atrás cierra y llama `onDismiss` una vez, sin correr botones', () => {
    const onPress = jest.fn()
    const onDismiss = jest.fn()
    disparar('¿Salir?', undefined, [{ text: 'Guardar', onPress }], { cancelable: true, onDismiss })
    const volver = screen.UNSAFE_getByType(Modal).props.onRequestClose
    act(() => { volver(); volver() })
    expect(screen.queryByText('¿Salir?')).toBeNull()
    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(onPress).not.toHaveBeenCalled()
  })

  it('regla 7: un aviso disparado con otro abierto espera y se muestran en orden', () => {
    disparar('Primero')
    disparar('Segundo')
    disparar('Tercero')
    expect(screen.getByText('Primero')).toBeTruthy()
    expect(screen.queryByText('Segundo')).toBeNull()
    tocar('OK')
    // Entre uno y otro la ventana se va: un doble toque no cae en el botón del siguiente.
    expect(screen.queryByRole('button')).toBeNull()
    pasarPausa()
    expect(screen.getByText('Segundo')).toBeTruthy()
    tocar('OK')
    pasarPausa()
    expect(screen.getByText('Tercero')).toBeTruthy()
  })

  it('regla 7: un aviso que dispara el propio botón aparece después', () => {
    disparar('Descartar', undefined, [{ text: 'Sí', onPress: () => avisar('No se descartó') }])
    tocar('Sí')
    pasarPausa()
    expect(screen.getByText('No se descartó')).toBeTruthy()
  })

  it.each([
    ['lanza', () => { throw new Error('boom') }],
    ['rechaza', () => Promise.reject(new Error('boom'))],
  ])('regla 9: un `onPress` que %s no deja la ventana abierta, no traba la cola y se registra', async (_como, falla) => {
    disparar('Uno', undefined, [{ text: 'Dale', onPress: falla }])
    disparar('Dos')
    tocar('Dale')
    await act(async () => {})
    expect(screen.queryByText('Uno')).toBeNull()
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ message: 'boom' }))
    pasarPausa()
    expect(screen.getByText('Dos')).toBeTruthy()
  })

  it('regla 10: se anuncia como alerta, con botones nombrados, de 48 o más y letra con tope', () => {
    disparar('Sin señal', 'La venta queda en el teléfono.')
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Sin señal. La venta queda en el teléfono.')
    // Solo nodos nativos: los compuestos repiten la prop. Una sola alerta, en el texto y no en el pie de botones.
    const alertas = screen.UNSAFE_root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'alert')
    expect(alertas.map((n) => [n.type, n.props.children])).toEqual([['Text', 'La venta queda en el teléfono.']])
    const ok = screen.getByRole('button', { name: 'OK' })
    expect(StyleSheet.flatten(ok.props.style).minHeight).toBeGreaterThanOrEqual(48)
    const rotulo = screen.UNSAFE_getAllByType(Text).find((t) => t.props.children === 'OK')!
    expect(rotulo.props.maxFontSizeMultiplier).toBe(maxFontScale)
  })
})

describe('avisar y el árbol de la app', () => {
  enPlataforma('android')

  it.each([
    [['Solo título']],
    [['Título', 'Mensaje']],
    [['Título', 'Mensaje', [{ text: 'Ir' }], { cancelable: true }]],
  ] as const)('regla 6: sin anfitrión cae al aviso nativo con los mismos argumentos (%j)', (args) => {
    const vista = render(<AvisoDeAppHost />)
    vista.unmount()
    avisar(...(args as unknown as Parameters<typeof avisar>))
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([args])
  })

  it('regla 8: el aviso sigue a la vista cuando la pantalla que lo disparó se desmonta', () => {
    const Pantalla = () => <Text onPress={() => avisar('Sesión cerrada')}>salir</Text>
    const arbol = (conPantalla: boolean) => <>{conPantalla ? <Pantalla /> : null}<AvisoDeAppHost /></>
    const vista = render(arbol(true))
    fireEvent.press(screen.getByText('salir'))
    vista.rerender(arbol(false))
    expect(screen.queryByText('salir')).toBeNull()
    expect(screen.getByText('Sesión cerrada')).toBeTruthy()
  })

  it('regla 8: el anfitrión va en el layout raíz, fuera del navegador', () => {
    const layout = fs.readFileSync(path.join(__dirname, '../../../../app/_layout.tsx'), 'utf8')
    expect(layout).toMatch(/<\/GuardiaDeVersion>[\s\S]*<AvisoDeAppHost \/>[\s\S]*<\/BottomSheetModalProvider>/)
  })
})

describe('un aviso igual a uno abierto o en espera', () => {
  enPlataforma('android')

  const TITULO = '¿Convertir en pedido?'
  const pedir = (convertir: () => void, onDismiss?: () => void) => avisar(TITULO, 'Pasa a pedido y reserva stock.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Convertir', onPress: convertir },
  ], onDismiss && { cancelable: true, onDismiss })

  it.each([['normal', React.Fragment], ['StrictMode', StrictMode]])('un doble toque muestra una sola ventana y corre la acción del último, una vez (%s)', (_modo, Envoltura) => {
    const convertir = [jest.fn(), jest.fn()]
    const descartes = [jest.fn(), jest.fn()]
    let toques = 0
    render(<Envoltura><Text onPress={() => { pedir(convertir[toques], descartes[toques]); toques += 1 }}>abrir</Text><AvisoDeAppHost /></Envoltura>)
    const abrir = screen.getByText('abrir')
    // Los dos toques llegan antes de que la ventana tape la pantalla.
    act(() => { abrir.props.onPress(); abrir.props.onPress() })
    expect(screen.getAllByText(TITULO)).toHaveLength(1)
    // El reemplazado termina como un cierre sin elegir, una vez; el que quedó abierto todavía no.
    expect(descartes.map((d) => d.mock.calls.length)).toEqual([1, 0])

    tocar('Convertir')
    pasarPausa()
    expect(screen.queryByText(TITULO)).toBeNull()
    expect(convertir.map((f) => f.mock.calls.length)).toEqual([0, 1])
    expect(logger.error).not.toHaveBeenCalled()
    expect(descartes.map((d) => d.mock.calls.length)).toEqual([1, 0])
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it('pedido de nuevo después de cerrar el primero, vuelve a mostrarse', () => {
    const convertir = jest.fn()
    const onDismiss = jest.fn()
    render(<AvisoDeAppHost />)
    act(() => pedir(convertir, onDismiss))
    tocar('Cancelar')
    const anuncios = (AccessibilityInfo.announceForAccessibility as jest.Mock).mock.calls.length
    // Todavía en la pausa: el primero ya se cerró, así que este no es un repetido.
    act(() => pedir(convertir, onDismiss))
    pasarPausa()
    expect(screen.getByText(TITULO)).toBeTruthy()
    // Es otro aviso: se anuncia de nuevo.
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(anuncios + 1)
    tocar('Convertir')
    expect(convertir).toHaveBeenCalledTimes(1)
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('uno que está esperando se reemplaza en su mismo lugar de la cola', () => {
    render(<AvisoDeAppHost />)
    const [primero, ultimo] = [jest.fn(), jest.fn()]
    act(() => { avisar('Info'); pedir(primero); avisar('Sin señal'); pedir(ultimo) })
    tocar('OK')
    pasarPausa()
    expect(screen.getByText(TITULO)).toBeTruthy()
    tocar('Convertir')
    expect([primero, ultimo].map((f) => f.mock.calls.length)).toEqual([0, 1])
    pasarPausa()
    expect(screen.getByText('Sin señal')).toBeTruthy()
    tocar('OK')
    pasarPausa()
    expect(botones()).toEqual([])
  })

  it.each([['normal', React.Fragment], ['StrictMode', StrictMode]])('si es el que está a la vista, la ventana sigue abierta y no se anuncia de nuevo (%s)', (_modo, Envoltura) => {
    render(<Envoltura><AvisoDeAppHost /></Envoltura>)
    const [primero, ultimo, alReemplazar] = [jest.fn(), jest.fn(), jest.fn()]
    act(() => pedir(primero, alReemplazar))
    const abierta = screen.UNSAFE_getByType(Modal)
    const boton = screen.UNSAFE_getAllByType(Button)[0]
    const anuncios = (AccessibilityInfo.announceForAccessibility as jest.Mock).mock.calls.length
    act(() => pedir(ultimo))
    // Sin pausa ni parpadeo: es la misma ventana, con los mismos botones montados.
    expect(screen.UNSAFE_getByType(Modal)).toBe(abierta)
    expect(screen.UNSAFE_getAllByType(Button)[0]).toBe(boton)
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(anuncios)
    expect(alReemplazar).toHaveBeenCalledTimes(1)
    const convertir = onPressDe('Convertir')
    act(() => { convertir(); convertir() })
    pasarPausa()
    expect([primero, ultimo, alReemplazar].map((f) => f.mock.calls.length)).toEqual([0, 1, 1])
    expect(botones()).toEqual([])
  })

  it.each([['ya redibujada', true], ['sin redibujar', false]])('un botón dibujado antes del reemplazo corre solo lo del último (%s)', (_como, redibujada) => {
    render(<AvisoDeAppHost />)
    const [primero, ultimo] = [jest.fn(), jest.fn()]
    act(() => pedir(primero))
    const viejo = onPressDe('Convertir')
    if (redibujada) {
      act(() => pedir(ultimo))
      act(() => { viejo(); viejo() })
    } else act(() => { pedir(ultimo); viejo(); viejo() })
    pasarPausa()
    expect([primero, ultimo].map((f) => f.mock.calls.length)).toEqual([0, 1])
    expect(botones()).toEqual([])
  })

  it('el atrás sigue las opciones del último, también con un atrás de antes del reemplazo', () => {
    render(<AvisoDeAppHost />)
    const [primero, ultimo] = [jest.fn(), jest.fn()]
    act(() => pedir(jest.fn(), primero))
    const atrasViejo = screen.UNSAFE_getByType(Modal).props.onRequestClose
    // El último no es `cancelable`: el atrás no lo cierra.
    act(() => { pedir(jest.fn()); atrasViejo() })
    atras()
    expect(screen.getByText(TITULO)).toBeTruthy()
    act(() => pedir(jest.fn(), ultimo))
    atras()
    pasarPausa()
    expect(botones()).toEqual([])
    expect([primero, ultimo].map((f) => f.mock.calls.length)).toEqual([1, 1])
  })

  it('tres seguidos: manda el tercero y cada reemplazado termina una vez, sin correr sus botones', () => {
    render(<AvisoDeAppHost />)
    const acciones = [jest.fn(), jest.fn(), jest.fn()]
    const cierres = [jest.fn(), jest.fn(), jest.fn()]
    act(() => acciones.forEach((accion, i) => pedir(accion, cierres[i])))
    tocar('Convertir')
    pasarPausa()
    expect(acciones.map((f) => f.mock.calls.length)).toEqual([0, 0, 1])
    expect(cierres.map((f) => f.mock.calls.length)).toEqual([1, 1, 0])
    expect(botones()).toEqual([])
  })

  it.each([
    ['el título', ['Otro', 'Mensaje', [{ text: 'Ir' }]]],
    ['el mensaje', ['Título', 'Otro', [{ text: 'Ir' }]]],
    ['el texto de un botón', ['Título', 'Mensaje', [{ text: 'Otro' }]]],
  ] as const)('si cambia %s, es otro aviso y espera su turno', (_que, args) => {
    render(<AvisoDeAppHost />)
    act(() => { avisar('Título', 'Mensaje', [{ text: 'Ir' }]); avisar(...(args as unknown as Parameters<typeof avisar>)) })
    tocar('Ir')
    pasarPausa()
    expect(screen.getByText(args[0])).toBeTruthy()
    expect(screen.getByText(args[1])).toBeTruthy()
    expect(botones()).toEqual([args[2][0].text])
  })
})

/** Un pedido siempre con el mismo texto y un espía por cada cosa que puede correr. */
function gemelo(cancelable = true, alConfirmar?: () => void) {
  const [si, no, cierre] = [jest.fn(), jest.fn(), jest.fn()]
  const pedir = () => avisar('T', 'm', [{ text: 'No', style: 'cancel', onPress: no }, { text: 'Sí', onPress: () => { si(); alConfirmar?.() } }], { cancelable, onDismiss: cierre })
  return { si, no, cierre, pedir }
}

const veces = (...espias: jest.Mock[]) => espias.map((e) => e.mock.calls.length)
const atrasDibujado = () => screen.UNSAFE_getByType(Modal).props.onRequestClose as () => void
const variantes = () => screen.UNSAFE_getAllByType(Button).map((b) => b.props.variant)

describe.each([['normal', React.Fragment], ['StrictMode', StrictMode]])('el reemplazo, efecto por efecto (%s)', (_modo, Envoltura) => {
  enPlataforma('android')
  const anuncio = () => AccessibilityInfo.announceForAccessibility as jest.Mock
  beforeEach(() => {
    anuncio().mockClear()
    render(<Envoltura><AvisoDeAppHost /></Envoltura>)
  })

  it.each(['Sí', 'No', 'atrás'])('cuatro iguales juntos y después %s: cada reemplazado solo se descarta, una vez', (como) => {
    const g = [0, 1, 2, 3].map(() => gemelo())
    act(() => { for (const x of g) x.pedir() })
    expect(g.map((x) => veces(x.si, x.no, x.cierre))).toEqual([[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 0]])
    if (como === 'atrás') atras()
    else tocar(como)
    pasarPausa()
    const ultimo = { Sí: [1, 0, 0], No: [0, 1, 0], atrás: [0, 0, 1] }[como]
    expect(g.map((x) => veces(x.si, x.no, x.cierre))).toEqual([[0, 0, 1], [0, 0, 1], [0, 0, 1], ultimo])
    expect(botones()).toEqual([])
  })

  it.each([['sin redibujar', false], ['ya redibujada', true]])('botón y atrás de antes del reemplazo (%s): corre solo lo del último, una vez, y el reemplazado se descarta', (_como, redibujada) => {
    const [a, b] = [gemelo(), gemelo()]
    act(a.pedir)
    const viejo = onPressDe('Sí')
    const atrasViejo = atrasDibujado()
    const tocarViejos = () => { viejo(); viejo(); atrasViejo() }
    if (redibujada) {
      act(b.pedir)
      act(tocarViejos)
    } else act(() => { b.pedir(); tocarViejos() })
    pasarPausa()
    act(() => { viejo(); atrasViejo() })
    expect([a, b].map((x) => veces(x.si, x.no, x.cierre))).toEqual([[0, 0, 1], [1, 0, 0]])
    expect(botones()).toEqual([])
  })

  it.each([[true, false], [false, true]])('atrás de antes del reemplazo, `cancelable` %s reemplazado por %s: decide el último', (primero, segundo) => {
    const [a, b] = [gemelo(primero), gemelo(segundo)]
    act(a.pedir)
    const viejo = atrasDibujado()
    act(() => { b.pedir(); viejo() })
    pasarPausa()
    expect(veces(a.cierre, b.cierre)).toEqual([1, segundo ? 1 : 0])
    expect(botones()).toHaveLength(segundo ? 0 : 2)
    if (!segundo) {
      atras()
      expect(botones()).toHaveLength(2)
    }
  })

  it('un botón de un aviso ya cerrado no toca a uno igual pedido después', () => {
    const [a, b] = [gemelo(), gemelo()]
    act(a.pedir)
    const viejo = onPressDe('Sí')
    act(() => { viejo(); b.pedir(); viejo() })
    pasarPausa()
    act(() => viejo())
    expect(botones()).toHaveLength(2)
    expect([a, b].map((x) => veces(x.si, x.no, x.cierre))).toEqual([[1, 0, 0], [0, 0, 0]])
  })

  it.each([['con el primero a la vista', false], ['durante la pausa', true]])('uno que espera se reemplaza sin perder su lugar (%s)', (_cuando, enPausa) => {
    const [a, b] = [gemelo(), gemelo()]
    act(() => { avisar('1'); a.pedir(); avisar('3') })
    if (enPausa) tocar('OK')
    act(b.pedir)
    if (!enPausa) tocar('OK')
    pasarPausa()
    tocar('Sí')
    pasarPausa()
    expect(screen.getByText('3')).toBeTruthy()
    tocar('OK')
    pasarPausa()
    expect(botones()).toEqual([])
    expect([a, b].map((x) => veces(x.si, x.no, x.cierre))).toEqual([[0, 0, 1], [1, 0, 0]])
    expect(anuncio().mock.calls.map(([texto]) => texto)).toEqual(['1', 'T. m', '3'])
  })

  it.each(['desde su propio botón', 'durante la pausa'])('uno igual pedido después del cierre (%s) es nuevo: espera la pausa y se anuncia otra vez', (donde) => {
    const b = gemelo()
    const a = gemelo(true, donde === 'desde su propio botón' ? b.pedir : undefined)
    act(a.pedir)
    tocar('Sí')
    if (donde === 'durante la pausa') act(b.pedir)
    expect(botones()).toEqual([])
    pasarPausa()
    expect(botones()).toHaveLength(2)
    expect(anuncio()).toHaveBeenCalledTimes(2)
    expect(veces(a.cierre, b.cierre)).toEqual([0, 0])
    tocar('Sí')
    expect(b.si).toHaveBeenCalledTimes(1)
  })

  it('el `onDismiss` de un reemplazado que lanza, o que pide otro aviso, no traba la cola', () => {
    const b = gemelo()
    const mismos = [{ text: 'No' }, { text: 'Sí' }]
    act(() => {
      avisar('T', 'm', mismos, { onDismiss: () => { throw new Error('boom') } })
      avisar('T', 'm', mismos, { onDismiss: () => avisar('otro') })
      b.pedir()
    })
    expect(logger.error).toHaveBeenCalledTimes(1)
    tocar('Sí')
    pasarPausa()
    expect(b.si).toHaveBeenCalledTimes(1)
    expect(screen.getByText('otro')).toBeTruthy()
    tocar('OK')
    pasarPausa()
    expect(botones()).toEqual([])
  })

  it.each([
    ['se cruzan cancelar y destructivo', ['cancel', 'destructive'], ['destructive', 'cancel'], ['peligroFuerte', 'secundario']],
    ['el destructivo pasa de un botón al otro', [undefined, 'destructive'], ['destructive', undefined], ['peligroFuerte', 'primario']],
  ] as const)('con otros estilos (%s), un botón dibujado antes corre lo suyo del último pedido', (_que, antes, despues, dibujadas) => {
    const espias = () => ({ x: jest.fn(), y: jest.fn(), cierre: jest.fn() })
    const [viejo, ultimo] = [espias(), espias()]
    const pedir = (estilos: typeof antes | typeof despues, e: ReturnType<typeof espias>) => disparar('S', undefined, [
      { text: 'X', style: estilos[0], onPress: e.x },
      { text: 'Y', style: estilos[1], onPress: e.y },
    ], { cancelable: true, onDismiss: e.cierre })
    pedir(antes, viejo)
    expect(botones()).toEqual(['Y', 'X'])
    const xDeAntes = onPressDe('X')
    pedir(despues, ultimo)
    expect(botones()).toEqual(['X', 'Y'])
    expect(variantes()).toEqual(dibujadas)
    act(() => { xDeAntes(); xDeAntes() })
    pasarPausa()
    expect(veces(ultimo.x, ultimo.y, ultimo.cierre)).toEqual([1, 0, 0])
    expect(veces(viejo.x, viejo.y, viejo.cierre)).toEqual([0, 0, 1])
    expect(botones()).toEqual([])
  })

  it('cada botón corre solo lo suyo, también si dos tienen el mismo texto', () => {
    const f = [jest.fn(), jest.fn(), jest.fn()]
    const tres = [{ text: 'c', style: 'cancel' as const, onPress: f[0] }, { text: 'n', onPress: f[1] }, { text: 'd', style: 'destructive' as const, onPress: f[2] }]
    for (const [i, texto] of ['c', 'n', 'd'].entries()) {
      disparar('N', 'm', tres)
      expect(botones()).toEqual(['d', 'n', 'c'])
      expect(variantes()).toEqual(['peligroFuerte', 'primario', 'secundario'])
      tocar(texto)
      pasarPausa()
      expect(veces(...f)).toEqual([0, 1, 2].map((j) => (j <= i ? 1 : 0)))
    }
    const g = [jest.fn(), jest.fn()]
    disparar('R', 'm', [{ text: 'r', onPress: g[0] }, { text: 'r', onPress: g[1] }])
    act(() => screen.UNSAFE_getAllByType(Button)[1].props.onPress())
    expect(veces(...g)).toEqual([0, 1])
    pasarPausa()
    disparar('solo')
    expect(botones()).toEqual(['OK'])
    tocar('OK')
    pasarPausa()
    expect(botones()).toEqual([])
  })
})

describe.each([['normal', React.Fragment], ['StrictMode', StrictMode]])('el orden de la cola (%s)', (_modo, Envoltura) => {
  enPlataforma('android')
  beforeEach(() => { render(<Envoltura><AvisoDeAppHost /></Envoltura>) })

  it('tres pedidos juntos, con doble toque en cada uno: salen en orden y cada botón corre una vez', () => {
    const orden: string[] = []
    act(() => { for (const t of ['1', '2', '3']) avisar(t, undefined, [{ text: `b${t}`, onPress: () => { orden.push(t) } }]) })
    for (const t of ['1', '2', '3']) {
      const boton = onPressDe(`b${t}`)
      act(() => { boton(); boton() })
      pasarPausa()
    }
    expect(orden).toEqual(['1', '2', '3'])
    expect(botones()).toEqual([])
  })

  it('uno igual pedido por el propio botón es nuevo y va detrás de los que ya esperaban', () => {
    act(() => {
      avisar('X', undefined, [{ text: 'otra', onPress: () => avisar('X', undefined, [{ text: 'otra' }]) }])
      avisar('Y')
    })
    tocar('otra')
    pasarPausa()
    expect(screen.getByText('Y')).toBeTruthy()
    tocar('OK')
    pasarPausa()
    expect(screen.getByText('X')).toBeTruthy()
  })

  it('pedido durante la pausa, espera la pausa entera: 300 ms', () => {
    const avanzar = (ms: number) => act(() => { jest.advanceTimersByTime(ms) })
    disparar('A')
    tocar('OK')
    avanzar(200)
    disparar('B')
    avanzar(99)
    expect(botones()).toEqual([])
    avanzar(1)
    expect(screen.getByText('B')).toBeTruthy()
  })

  it('un botón o un atrás de un aviso ya cerrado no tocan el siguiente', () => {
    const uno = jest.fn()
    act(() => { avisar('A', undefined, [{ text: 'a', onPress: uno }]); avisar('B', undefined, undefined, { cancelable: true }) })
    const viejo = onPressDe('a')
    const atrasViejo = screen.UNSAFE_getByType(Modal).props.onRequestClose
    act(() => viejo())
    pasarPausa()
    act(() => { viejo(); atrasViejo() })
    pasarPausa()
    expect(screen.getByText('B')).toBeTruthy()
    expect(uno).toHaveBeenCalledTimes(1)
  })

  it('el atrás cierra solo el `cancelable`, su `onDismiss` puede pedir otro, y un botón nunca lo corre', () => {
    const onDismiss = jest.fn(() => avisar('Después'))
    disparar('A', undefined, undefined, { cancelable: true, onDismiss })
    atras()
    pasarPausa()
    expect(screen.getByText('Después')).toBeTruthy()
    atras()
    pasarPausa()
    expect(screen.getByText('Después')).toBeTruthy()
    tocar('OK')
    pasarPausa()
    disparar('A', undefined, undefined, { cancelable: true, onDismiss })
    tocar('OK')
    pasarPausa()
    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(botones()).toEqual([])
  })

  it('un `onDismiss` que lanza, al reemplazar o con el atrás, se registra y no traba la cola', () => {
    const falla = () => { throw new Error('boom') }
    const convertir = jest.fn()
    const pedir = (hacer: () => void) => avisar('¿Convertir?', undefined, [{ text: 'Convertir', onPress: hacer }], { cancelable: true, onDismiss: falla })
    act(() => { pedir(jest.fn()); pedir(convertir); avisar('Sin señal') })
    expect(logger.error).toHaveBeenCalledTimes(1)
    expect(screen.getAllByText('¿Convertir?')).toHaveLength(1)
    atras()
    expect(logger.error).toHaveBeenCalledTimes(2)
    expect(convertir).not.toHaveBeenCalled()
    pasarPausa()
    expect(screen.getByText('Sin señal')).toBeTruthy()
  })
})

describe('la cola cuando cambia lo de alrededor', () => {
  enPlataforma('android')

  // Pérdida aceptada (decisión del 28-12): el anfitrión solo se va si falla el layout raíz.
  it('si el anfitrión se desmonta, lo pendiente se pierde sin correr nada y el nuevo anfitrión funciona', () => {
    const arbol = (con: boolean) => <><Text>raíz</Text>{con ? <AvisoDeAppHost /> : null}</>
    const vista = render(arbol(true))
    const [onPress, onDismiss] = [jest.fn(), jest.fn()]
    act(() => { avisar('Info'); avisar('A', undefined, [{ text: 'a', onPress }], { cancelable: true, onDismiss }) })
    vista.rerender(arbol(false))
    avisar('sin anfitrión')
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([['sin anfitrión']])
    vista.rerender(arbol(true))
    pasarPausa()
    expect(botones()).toEqual([])
    expect(onPress).not.toHaveBeenCalled()
    expect(onDismiss).not.toHaveBeenCalled()
    disparar('A', undefined, [{ text: 'a', onPress }])
    tocar('a')
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('pedido antes de montar el anfitrión, aun desde un efecto del mismo primer dibujado, va una vez al aviso nativo', () => {
    const Temprana = () => { useEffect(() => { avisar('temprano', 'm') }, []); return null }
    render(<><Temprana /><AvisoDeAppHost /></>)
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([['temprano', 'm']])
    pasarPausa()
    expect(botones()).toEqual([])
  })

  it.each([['se desmonta', true], ['sigue montada', false]])('regla 8: la cola avanza y corre sus botones si la pantalla que pidió %s', (_como, desmonta) => {
    const quitar = jest.fn()
    const pedir = () => { avisar('Info'); avisar('¿Quitar?', undefined, [{ text: 'Quitar', onPress: quitar }]) }
    // El primer nodo queda fijo: si es el que se va, la librería de pruebas ignora los toques.
    const arbol = (conPantalla: boolean) => <><Text>raíz</Text>{conPantalla ? <Text onPress={pedir}>abrir</Text> : null}<AvisoDeAppHost /></>
    const vista = render(arbol(true))
    fireEvent.press(screen.getByText('abrir'))
    if (desmonta) vista.rerender(arbol(false))
    expect(screen.getByText('Info')).toBeTruthy()
    expect(screen.queryByText('¿Quitar?')).toBeNull()
    tocar('OK')
    expect(screen.queryByText('Info')).toBeNull()
    pasarPausa()
    tocar('Quitar')
    expect(quitar).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('¿Quitar?')).toBeNull()
  })
})

describe('avisar en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos aunque haya anfitrión, sin ventana de la app', () => {
    const args: Parameters<typeof avisar> = ['¿Anular?', 'No se puede deshacer.', [{ text: 'Anular', style: 'destructive', onPress: jest.fn() }], { cancelable: true, onDismiss: jest.fn() }]
    render(<AvisoDeAppHost />)
    disparar(...args)
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([args])
    expect(screen.queryByText('¿Anular?')).toBeNull()
    expect(screen.UNSAFE_queryByType(Modal)).toBeNull()
  })

  it('dos iguales van los dos al aviso del sistema, sin que la app corra ningún `onDismiss`', () => {
    render(<AvisoDeAppHost />)
    const [a, b] = [gemelo(), gemelo()]
    act(() => { a.pedir(); b.pedir() })
    expect((Alert.alert as jest.Mock).mock.calls.map((l) => l[3].onDismiss)).toEqual([a.cierre, b.cierre])
    expect(veces(a.cierre, b.cierre)).toEqual([0, 0])
    expect(botones()).toEqual([])
  })

  it('la plataforma se mira en cada llamada, no al montar', () => {
    render(<AvisoDeAppHost />)
    disparar('En iPhone')
    jest.replaceProperty(Platform, 'OS', 'android')
    disparar('En Android')
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([['En iPhone']])
    expect(screen.getByText('En Android')).toBeTruthy()
  })
})

it('la plataforma fijada por un bloque no pasa al siguiente', () => {
  expect(Platform.OS).toBe('ios')
})
