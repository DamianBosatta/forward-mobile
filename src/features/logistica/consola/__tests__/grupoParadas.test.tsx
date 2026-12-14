import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import { HojaDeRutaVista } from '../HojaDeRutaVista'
import { resumenRuta } from '../hojaDeRuta'

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => {
    const w = mockAncho()
    return { width: w, height: 800, isLarge: w >= 600, isTablet: w >= 600, isTabletLandscape: w >= 900, scale: (n: number) => n }
  },
}))

const p = (id: string, orden: number, cliente: string, direccion: string, estado: number = EstadoParada.Pendiente, nota?: number) =>
  ({ id, orden, ventaId: 'v' + id, clienteNombre: cliente, direccion, telefono: '1', cantidadBultos: 1, montoTotal: 10, latitud: 0, longitud: 0, estado, numeroNotaEntrega: nota }) as unknown as ParadaDto
const L = (id: string, orden: number, estado?: number, nota?: number) => p(id, orden, 'López Limpieza', 'Av. Mitre 1234', estado, nota)
const props = { soloLectura: false, puedeReportar: true, onComoLlegar: jest.fn(), onLlamar: jest.fn(), puedeLlamar: () => true, onNota: jest.fn(), notaCargando: false }

describe.each(['light', 'dark'] as const)('consola: remitos de un mismo cliente (%s)', (tema) => {
  beforeEach(() => { conTema(tema); jest.clearAllMocks() })

  it.each([390, 1100])('inicial (%i px): remito 1 con Entregar y remito 2 en espera', (ancho) => {
    mockAncho.mockReturnValue(ancho)
    const onLlegue = jest.fn()
    render(<HojaDeRutaVista {...props} onLlegue={onLlegue} resumen={resumenRuta([L('a', 1, undefined, 123), L('b', 2, undefined, 124)])} />)
    expect(screen.getByText('Remito 1 de 2')).toBeTruthy()
    expect(screen.getByText('NTE123')).toBeTruthy()
    expect(screen.getByText('Remito 2 de 2')).toBeTruthy()
    expect(screen.getByText('Se habilita al cerrar el anterior')).toBeTruthy()
    expect(screen.getByText('0 de 2 cerrados')).toBeTruthy()
    expect(screen.getByText('López Limpieza · 2 pedidos')).toBeTruthy()
    expect(screen.getAllByLabelText('Entregar remito 1 de 2')).toHaveLength(1)
    expect(screen.queryByLabelText('Entregar remito 2 de 2')).toBeNull()
    fireEvent.press(screen.getByLabelText('Entregar remito 1 de 2'))
    expect(onLlegue).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
  })

  it.each([EstadoParada.Entregado, EstadoParada.NoEntregado])('cerrado el 1 (estado %s) el 2 queda habilitado', (estado) => {
    render(<HojaDeRutaVista {...props} onLlegue={jest.fn()} resumen={resumenRuta([L('a', 1, estado), L('b', 2)])} />)
    expect(screen.getByText('1 de 2 cerrados')).toBeTruthy()
    expect(screen.getByLabelText('Entregar remito 2 de 2')).toBeTruthy()
    expect(screen.queryByText('Se habilita al cerrar el anterior')).toBeNull()
    expect(screen.getByLabelText(estado === EstadoParada.Entregado ? 'Estado: Entregado' : 'Estado: No entregado')).toBeTruthy()
  })

  it('con los dos cerrados dice "2 de 2 cerrados" en Hechas', () => {
    render(<HojaDeRutaVista {...props} onLlegue={jest.fn()} resumen={resumenRuta([L('a', 1, EstadoParada.Entregado), L('b', 2, EstadoParada.NoEntregado)])} />)
    expect(screen.getByText('2 de 2 cerrados')).toBeTruthy()
    expect(screen.queryByLabelText(/Entregar remito/)).toBeNull()
  })

  it('un grupo que no es la próxima parada va en una sola tarjeta en Después', () => {
    render(<HojaDeRutaVista {...props} onLlegue={jest.fn()} resumen={resumenRuta([p('k', 1, 'Kiosco', 'San Martín 90'), L('a', 2), L('b', 3)])} />)
    expect(screen.getByText('Después (2)')).toBeTruthy()
    expect(screen.getAllByText('Remito 1 de 2')).toHaveLength(1)
    expect(screen.getByText('Remito 2 de 2')).toBeTruthy()
  })

  it('una parada de un solo pedido se ve como siempre: sin remitos ni resumen de grupo', () => {
    render(<HojaDeRutaVista {...props} onLlegue={jest.fn()} resumen={resumenRuta([p('a', 1, 'Uno', 'D1'), p('b', 2, 'Dos', 'D2')])} />)
    expect(screen.queryByText(/Remito \d de/)).toBeNull()
    expect(screen.queryByText(/cerrados/)).toBeNull()
    expect(screen.getByText('Uno')).toBeTruthy()
  })
})
