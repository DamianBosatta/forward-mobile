import { StyleSheet } from 'react-native'
import type { screen } from '@testing-library/react-native'
import { useThemeStore } from '@/libs/theme'

export const TEMAS = ['light', 'dark'] as const

export function conTema(tema: 'light' | 'dark') {
  useThemeStore.setState({ mode: tema })
}

/** Estilo aplanado de un elemento (resuelve el estilo-función de Pressable). */
export function estilo(el: { props: { style?: unknown } }) {
  const s = el.props.style
  return StyleSheet.flatten(typeof s === 'function' ? s({ pressed: false }) : s) ?? {}
}

/** Estilo de la caja que rodea a un campo: el primer ancestro con radio. */
export function cajaDe(campo: ReturnType<typeof screen.getByLabelText>) {
  let n = campo.parent
  while (n && StyleSheet.flatten(n.props.style)?.borderRadius === undefined) n = n.parent
  return StyleSheet.flatten(n?.props.style)
}
