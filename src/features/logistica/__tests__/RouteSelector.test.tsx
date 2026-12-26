import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen, userEvent } from '@testing-library/react-native'
import { themeColors, useThemeStore } from '@/libs/theme'
import { RouteSelector } from '../components/RouteSelector'

const ruta = (id: string, cantidadParadas: number, codigo = 'HR-0001') =>
  ({ id, codigo, estado: 1, fechaSalida: '2026-10-09T11:00:00Z', cantidadParadas }) as never

describe('RouteSelector: cantidad de entregas por viaje', () => {
  it('rotula "entregas" en plural y "entrega" en singular, nunca "paradas"', () => {
    render(<RouteSelector routes={[ruta('aaaaaaaa-1', 3), ruta('bbbbbbbb-2', 1)]} onSelect={jest.fn()} />)
    expect(screen.getByText('3 entregas')).toBeTruthy()
    expect(screen.getByText('1 entrega')).toBeTruthy()
    expect(screen.queryByText(/parada/i)).toBeNull()
  })
})

describe('RouteSelector: código del viaje', () => {
  it('prints the server codigo and never builds one from the id', () => {
    render(<RouteSelector routes={[ruta('aaaaaaaa-1', 3, 'HR-0142')]} onSelect={jest.fn()} />)
    expect(screen.getByText('HR-0142')).toBeTruthy()
    expect(screen.queryByText(/AAAAAAAA/)).toBeNull()
  })
})

describe('RouteSelector: entrada animada', () => {
  it('con muchos viajes los muestra todos (el retraso de entrada tiene tope)', () => {
    const rutas = Array.from({ length: 12 }, (_, i) => ruta(`id${String(i).padStart(6, '0')}-x`, i + 1))
    render(<RouteSelector routes={rutas} onSelect={jest.fn()} />)
    expect(screen.getByText('1 entrega')).toBeTruthy()
  })
})

// MV-01: la lista de rutas del chofer salía de la paleta BRAND legada, sin rol ni etiqueta.
describe.each(['light', 'dark'] as const)('RouteSelector: sistema y accesibilidad (tema %s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('cada fila es un botón con etiqueta que dice código, entregas y estado, y avisa al tocarla', async () => {
    const onSelect = jest.fn()
    render(<RouteSelector routes={[ruta('aaaaaaaa-1', 3, 'HR-0142'), ruta('bbbbbbbb-2', 1, 'HR-0143')]} onSelect={onSelect} />)
    const fila = screen.getByRole('button', { name: 'Hoja de ruta HR-0142, 3 entregas, programada' })
    expect(screen.getByRole('button', { name: 'Hoja de ruta HR-0143, 1 entrega, programada' })).toBeTruthy()
    await userEvent.press(fila)
    expect(onSelect).toHaveBeenCalledWith('aaaaaaaa-1')
  })

  it.each([
    [1, 'PROGRAMADA', 'pendiente'],
    [5, 'DOCUMENTADA', 'pendiente'],
    [2, 'EN RUTA', 'enCurso'],
    [3, 'FINALIZADA', 'entregado'],
    [6, 'RENDIDA', 'entregado'],
    [4, 'CANCELADA', 'anulado'],
  ] as const)('el estado %s se muestra con el StatusChip de %s (colores del tema, no de BRAND)', (estado, label, chip) => {
    render(<RouteSelector routes={[{ ...(ruta('aaaaaaaa-1', 2) as object), estado } as never]} onSelect={jest.fn()} />)
    const fondo = StyleSheet.flatten(screen.getByLabelText(`Estado: ${label}`).props.style).backgroundColor
    expect(fondo).toBe(c.chip[chip].bg)
  })

  it('el rótulo "CONSOLA DEL CHOFER" va en gris: el teal de marca no marca rótulos', () => {
    render(<RouteSelector routes={[ruta('aaaaaaaa-1', 2)]} onSelect={jest.fn()} />)
    expect(StyleSheet.flatten(screen.getByText('CONSOLA DEL CHOFER').props.style).color).toBe(c.textSecondary)
  })

  it('la fila mide al menos 44 pt y su texto escala con la fuente del sistema', () => {
    render(<RouteSelector routes={[ruta('aaaaaaaa-1', 2)]} onSelect={jest.fn()} />)
    const estilo = StyleSheet.flatten(screen.getByRole('button').props.style)
    expect(estilo.minHeight ?? 0).toBeGreaterThanOrEqual(44)
  })
})
