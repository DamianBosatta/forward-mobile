import React from 'react'
import fs from 'fs'
import path from 'path'
import { AccessibilityInfo, Alert, Modal, StyleSheet, Text } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { avisar } from '@/core/avisos/avisar'
import { logger } from '@/core/utils/logger'
import { maxFontScale, themeColors, useThemeStore } from '@/libs/theme'
import { AvisoDeAppHost } from '../fw/AvisoDeApp'
import { Button } from '../fw/Button'

let mockAncho = 390
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockAncho, height: 700, scale: 2, fontScale: 1 }),
}))

/** Más que la pausa entre un aviso y el siguiente. */
const pasarPausa = () => act(() => { jest.advanceTimersByTime(1000) })
const disparar = (...args: Parameters<typeof avisar>) => act(() => { avisar(...args) })
const tocar = (texto: string) => fireEvent.press(screen.getByRole('button', { name: texto }))
const botones = () => screen.queryAllByRole('button').map((b) => b.props.accessibilityLabel)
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
    expect(fondo('Descartar')).toBe(c.dangerFill)
    expect(fondo('Guardar')).toBe(c.primaryBg)
    expect(fondo('Seguir editando')).toBe(c.surface)
  })

  it('regla 3: dos principales conservan el orden en que se pasaron', () => {
    disparar('Retomar', undefined, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Como presupuesto' }, { text: 'Como pedido' }])
    expect(botones()).toEqual(['Como presupuesto', 'Como pedido', 'Cancelar'])
  })

  it('regla 4: tocar un botón cierra y corre lo suyo una sola vez, aun con un segundo toque', () => {
    const convertir = jest.fn()
    const cancelar = jest.fn()
    disparar('¿Convertir?', undefined, [{ text: 'Cancelar', style: 'cancel', onPress: cancelar }, { text: 'Convertir', onPress: convertir }])
    const [si, no] = ['Convertir', 'Cancelar'].map((l) => screen.UNSAFE_getAllByType(Button).find((b) => b.props.label === l)!.props.onPress)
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
    expect(screen.UNSAFE_root.findAll((n) => n.props.accessibilityRole === 'alert').length).toBeGreaterThan(0)
    const ok = screen.getByRole('button', { name: 'OK' })
    expect(StyleSheet.flatten(ok.props.style).minHeight).toBeGreaterThanOrEqual(48)
    const rotulo = screen.UNSAFE_getAllByType(Text).find((t) => t.props.children === 'OK')!
    expect(rotulo.props.maxFontSizeMultiplier).toBe(maxFontScale)
  })
})

describe('avisar y el árbol de la app', () => {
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
