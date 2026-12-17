import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import type { DireccionEntrega } from '@/libs/api-client/direcciones-entrega'
import type { DireccionEntregaVenta } from '../hooks/useDireccionEntregaVenta'
import { DireccionDeEntrega } from '../components/DireccionDeEntrega'
import { AVISO_GUARDADA_INACTIVA, AVISO_SIN_UBICAR } from '../lib/direccionEntrega'

const PRINCIPAL = { id: 'd1', nombre: 'Local centro', direccion: 'Güemes 3480', localidad: 'Mar del Plata', esPrincipal: true, sinUbicar: false } as DireccionEntrega
const DEPOSITO = { id: 'd2', nombre: 'Depósito', direccion: 'Ruta 2 km 400', localidad: 'Santa Clara', esPrincipal: false, sinUbicar: true } as DireccionEntrega

const dir = (extra: Partial<DireccionEntregaVenta> = {}): DireccionEntregaVenta => ({
  lista: [PRINCIPAL, DEPOSITO], cargando: false, error: false, reintentar: jest.fn(), id: 'd1', elegida: PRINCIPAL, elegir: jest.fn(),
  hidratar: jest.fn(), guardadaInactiva: false, agregar: jest.fn().mockResolvedValue(true), agregando: false, errorAlAgregar: null,
  limpiarErrorAlAgregar: jest.fn(), ...extra,
}) as DireccionEntregaVenta

describe.each(TEMAS)('DireccionDeEntrega (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('marks the main address as checked and lets the seller pick another by id', () => {
    const d = dir()
    render(<DireccionDeEntrega dir={d} />)
    expect(screen.getByRole('radio', { name: /Güemes 3480/ }).props.accessibilityState).toMatchObject({ checked: true })
    fireEvent.press(screen.getByRole('radio', { name: /Ruta 2 km 400/ }))
    expect(d.elegir).toHaveBeenCalledWith('d2')
  })

  it('writes "Principal" and "Sin ubicar" as text and shows the unlocated notice only when the chosen one has no location', () => {
    const { rerender } = render(<DireccionDeEntrega dir={dir()} />)
    expect(screen.getByText('Principal')).toBeTruthy()
    expect(screen.getByText('Sin ubicar')).toBeTruthy()
    expect(screen.queryByText(AVISO_SIN_UBICAR)).toBeNull()
    rerender(<DireccionDeEntrega dir={dir({ id: 'd2', elegida: DEPOSITO })} />)
    expect(screen.getByText(AVISO_SIN_UBICAR)).toBeTruthy()
  })

  it('shows a compact card with "Agregar otra dirección" when there is a single address', () => {
    render(<DireccionDeEntrega dir={dir({ lista: [PRINCIPAL] })} />)
    expect(screen.getByTestId('direccion-unica')).toBeTruthy()
    expect(screen.queryByRole('radio')).toBeNull()
    expect(screen.getByRole('button', { name: 'Agregar otra dirección' })).toBeTruthy()
  })

  it('adds a new address from the sheet and uses it (validates the required fields first)', async () => {
    const d = dir()
    render(<DireccionDeEntrega dir={d} />)
    fireEvent.press(screen.getByRole('button', { name: 'Agregar dirección nueva' }))
    fireEvent.press(screen.getByRole('button', { name: 'Guardar y usar en esta venta' }))
    expect(d.agregar).not.toHaveBeenCalled()
    fireEvent.changeText(screen.getByPlaceholderText('Ej: Local centro'), 'Sucursal')
    fireEvent.changeText(screen.getByPlaceholderText('Ej: Güemes 3480'), 'Alem 100')
    fireEvent.changeText(screen.getByPlaceholderText('Ej: Mar del Plata'), 'Batán')
    fireEvent.press(screen.getByRole('button', { name: 'Guardar y usar en esta venta' }))
    expect(d.agregar).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Sucursal', direccion: 'Alem 100', localidad: 'Batán' }))
  })

  it('warns when the address stored in the sale is no longer available', () => {
    render(<DireccionDeEntrega dir={dir({ guardadaInactiva: true })} />)
    expect(screen.getByText(AVISO_GUARDADA_INACTIVA)).toBeTruthy()
  })

  it('shows a skeleton while loading and a retry on error', () => {
    const { rerender } = render(<DireccionDeEntrega dir={dir({ cargando: true, lista: [], elegida: undefined })} />)
    expect(screen.getByTestId('direcciones-cargando')).toBeTruthy()
    const d = dir({ error: true, lista: [], elegida: undefined })
    rerender(<DireccionDeEntrega dir={d} />)
    expect(screen.getByText('No pudimos cargar las direcciones.')).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }))
    expect(d.reintentar).toHaveBeenCalled()
  })
})
