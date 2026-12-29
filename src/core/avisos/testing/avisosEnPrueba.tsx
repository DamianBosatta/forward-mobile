/**
 * Solo para tests: mira y toca la ventana de `avisar()`. Todo se busca dentro del anfitrión, así la pantalla de abajo
 * (con sus botones y sus propios `Modal`) no se mezcla. `pasarPausa` necesita `jest.useFakeTimers()`.
 */
import React from 'react'
import { Modal, Platform } from 'react-native'
import { act, fireEvent, screen, within } from '@testing-library/react-native'
import { AvisoDeAppHost } from '@/core/ui/fw/AvisoDeApp'

/** Jest corre como iPhone en este repo: cada `describe` fija la suya, y se devuelve aunque la prueba falle. */
export function enPlataforma(cual: 'android' | 'ios') {
  let os: { restore: () => void }
  beforeEach(() => { os = jest.replaceProperty(Platform, 'OS', cual) })
  afterEach(() => os.restore())
}

/** La pieza bajo prueba con el anfitrión al lado. Sirve para `render` y como `wrapper` de `renderHook`. */
export function AnfitrionDeAvisos({ children }: { children?: React.ReactNode }) {
  return <>{children}<AvisoDeAppHost /></>
}

const anfitrion = () => screen.UNSAFE_getByType(AvisoDeAppHost)

/** Las consultas acotadas a la ventana: `ventana().getByText(…)`. */
export const ventana = () => within(anfitrion())

export const botonesDelAviso = (): string[] => ventana().queryAllByRole('button').map((b) => b.props.accessibilityLabel)

export const tocarBoton = (texto: string) => fireEvent.press(ventana().getByRole('button', { name: texto }))

export const atrasDeAndroid = () => act(() => { anfitrion().findByType(Modal).props.onRequestClose() })

/** Más que la pausa entre un aviso y el siguiente. */
export const pasarPausa = () => act(() => { jest.advanceTimersByTime(1000) })

/** Deja correr las promesas pendientes sin mover el reloj. `vueltas`: cuántas encadenadas alcanza a resolver. */
export const asentar = (vueltas = 10) => act(async () => { for (let i = 0; i < vueltas; i++) await Promise.resolve() })

/** Deja correr las promesas adelantando 10 ms el reloj falso, sin llegar a la pausa entre dos avisos. Necesita `jest.useFakeTimers()`. */
export const asentarConReloj = () => act(async () => { await jest.advanceTimersByTimeAsync(10) })
