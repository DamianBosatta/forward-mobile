import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { FilaDeTabla, FotoDeProducto, TarjetaDeLinea, TarjetaDeProducto } from '../components/TarjetaDeStock'
import { radii, space } from '@/libs/theme'
import { estilo } from '@/core/ui/fw/__testing__/tema'
import type { StockItem } from '@/libs/api-client/types'

jest.mock('expo-image', () => ({ Image: () => null }))

const item = (extra: Record<string, unknown>) =>
  ({ id: 's1', productoId: 'p1', producto: 'Make Lavajean', codigoPropio: 'PRO1', ...extra }) as unknown as StockItem

describe('TarjetaDeProducto: same stock rule as the list row', () => {
  it('0 available says "Sin stock" even when the server flags it as alert', () => {
    render(<TarjetaDeProducto item={item({ cantidadDisponible: 0, enAlerta: true })} onPress={jest.fn()} />)
    expect(screen.getByText('un. · Sin stock')).toBeTruthy()
    expect(screen.queryByText('un. · En alerta')).toBeNull()
    expect(screen.queryByText(/disponibles?$/)).toBeNull()
  })

  it('stock above 0 flagged as alert still says "En alerta"', () => {
    render(<TarjetaDeProducto item={item({ cantidadDisponible: 8, enAlerta: true })} onPress={jest.fn()} />)
    expect(screen.getByText('un. · En alerta')).toBeTruthy()
    expect(screen.queryByText('un. · Sin stock')).toBeNull()
  })

  it('is a flat card without border', () => {
    render(<TarjetaDeProducto item={item({ cantidadDisponible: 50 })} onPress={jest.fn()} />)
    const e = estilo(screen.getByRole('button'))
    expect(e.borderRadius).toBe(radii.tarjetaPlana)
    expect(e.borderWidth).toBeUndefined()
  })

  it('healthy stock says "disponible"', () => {
    render(<TarjetaDeProducto item={item({ cantidadDisponible: 50, enAlerta: false })} onPress={jest.fn()} />)
    expect(screen.getByText('un. disponibles')).toBeTruthy()
  })
})

describe('stock cards, neutral look', () => {
  const root = () => estilo(screen.toJSON() as never)

  it('the fragrance line card is flat without border', () => {
    render(<TarjetaDeLinea item={item({ cantidadDisponible: 5 })} onPress={jest.fn()} abierta={false} onAlternar={jest.fn()} />)
    expect(root().borderRadius).toBe(radii.tarjetaPlana)
    expect(root().borderWidth).toBeUndefined()
  })

  it('the tablet table row is flat without border', () => {
    render(<FilaDeTabla item={item({ cantidadDisponible: 5 })} onPress={jest.fn()} conDeposito={false} />)
    expect(root().borderRadius).toBe(radii.tarjetaPlana)
    expect(root().borderWidth).toBeUndefined()
  })

  it('the tablet table row keeps vertical room and centers its status chip', () => {
    render(<FilaDeTabla item={item({ cantidadDisponible: 0, cantidadActual: -6 })} onPress={jest.fn()} conDeposito={false} />)
    expect(estilo(screen.getByRole('button')).paddingVertical).toBe(space[2])
    expect(estilo(screen.getByTestId('fila-estado-s1')).alignSelf).toBe('center')
  })

  it('the photo box uses the input radius', () => {
    render(<FotoDeProducto alto={96} />)
    expect(root().borderRadius).toBe(radii.entradaDeTexto)
  })
})
