import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { maxFontScale } from '@/libs/theme'
import { Segmented } from '../index'

const OPCIONES = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
  { value: 'system', label: 'Como el teléfono' },
] as const

describe('Segmented: ancho por contenido', () => {
  it('los segmentos crecen sin encogerse: ninguno fuerza flex:1 ni recorta la etiqueta', () => {
    render(<Segmented accessibilityLabel="Tema" options={[...OPCIONES]} value="system" onChange={jest.fn()} />)
    for (const op of OPCIONES) {
      const seg = StyleSheet.flatten(screen.getByRole('radio', { name: op.label }).props.style)
      expect(seg.flex).toBeUndefined()
      expect(seg.flexGrow).toBe(1)
      expect(seg.flexShrink).toBe(0)
    }
  })
})

// MV-07: con la fuente del sistema al máximo (2,0) la pestaña se recortaba; el resto de la app topa en maxFontScale.
describe('Segmented: tope de fuente', () => {
  it('cada etiqueta lleva maxFontSizeMultiplier = maxFontScale, elegida o no', () => {
    render(<Segmented accessibilityLabel="Tema" options={[...OPCIONES]} value="dark" onChange={jest.fn()} />)
    for (const op of OPCIONES) {
      expect(screen.getByText(op.label).props.maxFontSizeMultiplier).toBe(maxFontScale)
    }
  })
})
