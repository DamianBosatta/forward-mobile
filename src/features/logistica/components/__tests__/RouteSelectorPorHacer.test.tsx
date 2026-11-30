import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { RouteSelector } from '../RouteSelector'

const ruta = (id: string, estado: number) => ({ id, codigo: 'HR-0001', estado, fechaSalida: '2026-10-09T11:00:00Z', cantidadParadas: 2 }) as never

describe('RouteSelector: encabezado (F704, F717)', () => {
  it('cuenta solo las rutas por hacer, no las finalizadas', () => {
    render(<RouteSelector routes={[ruta('a-1', 1), ruta('b-2', 3), ruta('c-3', 3)]} onSelect={jest.fn()} />)
    expect(screen.getByText('Tenés 1 ruta por hacer')).toBeTruthy()
    expect(screen.queryByText(/para hoy/)).toBeNull()
  })

  it('con dos por hacer usa el plural', () => {
    render(<RouteSelector routes={[ruta('a-1', 1), ruta('b-2', 2)]} onSelect={jest.fn()} />)
    expect(screen.getByText('Tenés 2 rutas por hacer')).toBeTruthy()
  })

  it('con todas cerradas lo dice y el rótulo está en español', () => {
    render(<RouteSelector routes={[ruta('a-1', 3), ruta('b-2', 3)]} onSelect={jest.fn()} />)
    expect(screen.getByText('No tenés rutas por hacer')).toBeTruthy()
    expect(screen.getByText('CONSOLA DEL CHOFER')).toBeTruthy()
    expect(screen.queryByText('DRIVER CONSOLE')).toBeNull()
  })

  it('sigue mostrando la lista completa', () => {
    render(<RouteSelector routes={[ruta('aaaaaaaa-1', 1), ruta('bbbbbbbb-2', 3)]} onSelect={jest.fn()} />)
    expect(screen.getAllByText('HR-0001')).toHaveLength(2)
  })
})
