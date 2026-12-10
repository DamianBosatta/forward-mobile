import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import type { ParadaDto } from '@/libs/api-client/types'
import { HojaDeRutaVista } from '../HojaDeRutaVista'

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))

const parada = { id: 'a', orden: 1, ventaId: 'va', clienteNombre: 'Cli a', direccion: 'Calle A 1', telefono: '1', cantidadBultos: 1, montoTotal: 10, latitud: 0, longitud: 0, estado: 1 } as unknown as ParadaDto
const resumen = { total: 1, proxima: { parada, numero: 1 }, despues: [], reportadas: [], pospuestas: [] } as never
const base = { resumen, soloLectura: false, puedeReportar: true, onLlegue: jest.fn(), onComoLlegar: jest.fn(), onLlamar: jest.fn(), puedeLlamar: () => true, onNota: jest.fn(), notaCargando: false }

describe('HojaDeRutaVista pull to refresh', () => {
  beforeEach(() => conTema('light'))

  it('dragging down calls onRefrescar and the spinner mirrors refrescando', () => {
    const onRefrescar = jest.fn()
    const { rerender } = render(<HojaDeRutaVista {...base} refrescando={false} onRefrescar={onRefrescar} />)
    const control = screen.UNSAFE_getByType(require('react-native').ScrollView).props.refreshControl
    expect(control.props.refreshing).toBe(false)
    control.props.onRefresh()
    expect(onRefrescar).toHaveBeenCalledTimes(1)
    rerender(<HojaDeRutaVista {...base} refrescando onRefrescar={onRefrescar} />)
    expect(screen.UNSAFE_getByType(require('react-native').ScrollView).props.refreshControl.props.refreshing).toBe(true)
  })
})
