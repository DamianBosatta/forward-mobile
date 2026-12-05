import React from 'react'
import { StyleSheet, Text } from 'react-native'
import { render } from '@testing-library/react-native'
import { Entrada, entradaDe, ENTRADA } from '../Entrada'
import { StatusChip } from '../StatusChip'
import { themeColors } from '@/libs/theme'

describe('entradaDe', () => {
  it('no anima con Reduce Motion', () => {
    expect(entradaDe('tarjeta', 0, true)).toBeUndefined()
    expect(entradaDe('fila', 3, true)).toBeUndefined()
  })
  it('anima en filas y tarjetas sin Reduce Motion', () => {
    expect(entradaDe('fila', 2, false)).toBeDefined()
    expect(entradaDe('tarjeta', 0, false)).toBeDefined()
  })
  it('MP-R7-1: pasada la primera pantalla no hay entrada: ni demora invisible ni repetición al reciclar', () => {
    expect(entradaDe('fila', ENTRADA.fila.tope - 1, false)).toBeDefined()
    expect(entradaDe('fila', ENTRADA.fila.tope, false)).toBeUndefined()
    expect(entradaDe('fila', 40, false)).toBeUndefined()
    expect(entradaDe('tarjeta', ENTRADA.tarjeta.tope, false)).toBeUndefined()
  })
  it('mantiene las duraciones cortas', () => {
    expect(ENTRADA.fila.duracion).toBeLessThanOrEqual(450)
    expect(ENTRADA.tarjeta.duracion).toBeLessThanOrEqual(450)
  })
})

describe('Entrada', () => {
  it('renderiza a sus hijos', () => {
    const { getByText } = render(<Entrada tipo="fila" indice={1}><Text>hola</Text></Entrada>)
    expect(getByText('hola')).toBeTruthy()
  })
})

describe('StatusChip sobreExito', () => {
  it('conserva el estado escrito', () => {
    const { getByLabelText, getByText } = render(<StatusChip estado="entregado" label="Finalizada" sobreExito />)
    expect(getByLabelText('Estado: Finalizada')).toBeTruthy()
    expect(getByText('Finalizada')).toBeTruthy()
  })
  it('va en tinta con texto success: ni lima ni teal marcan estados (D5b, MV-01)', () => {
    const { getByLabelText, getByText } = render(<StatusChip estado="entregado" label="Finalizada" sobreExito />)
    expect(StyleSheet.flatten(getByLabelText('Estado: Finalizada').props.style).backgroundColor).toBe(themeColors.light.ink)
    expect(StyleSheet.flatten(getByText('Finalizada').props.style).color).toBe(themeColors.light.success)
  })
})
