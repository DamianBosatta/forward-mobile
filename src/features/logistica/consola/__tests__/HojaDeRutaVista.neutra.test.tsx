import React from 'react'
import { ScrollView } from 'react-native'
import { fireEvent, render, screen, within } from '@testing-library/react-native'
import { radii, space } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { Button } from '@/core/ui/fw'
import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import { HojaDeRutaVista } from '../HojaDeRutaVista'
import { resumenRuta } from '../hojaDeRuta'

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}))

const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => {
    const w = mockAncho()
    return { width: w, height: 800, isLarge: w >= 600, isTablet: w >= 600, isTabletLandscape: w >= 900, scale: (n: number) => n }
  },
}))

const p = (id: string, orden: number, estado: number = EstadoParada.Pendiente) =>
  ({ id, orden, ventaId: 'v' + id, clienteNombre: 'Cliente ' + id, direccion: 'Calle ' + id, telefono: '1', cantidadBultos: 1, montoTotal: 10, latitud: 0, longitud: 0, estado }) as unknown as ParadaDto

describe.each(TEMAS)('HojaDeRutaVista, panel fijo (%s)', (tema) => {
  beforeEach(() => { conTema(tema); mockAncho.mockReturnValue(390) })

  it.each([390, 1100])('a %i px, con la llegada marcada el botón del pie dice «Entregar», con el alto de «¡Llegué!», y abre la parada', (ancho) => {
    mockAncho.mockReturnValue(ancho)
    const onLlegue = jest.fn()
    const marcada = { ...p('a', 1), llegadaMarcadaEn: '2026-12-24T13:42:00Z' } as ParadaDto
    render(
      <HojaDeRutaVista resumen={resumenRuta([marcada, p('b', 2)])} soloLectura={false} puedeReportar puedeLlamar={() => true} notaCargando={false}
        onLlegue={onLlegue} onComoLlegar={jest.fn()} onLlamar={jest.fn()} onNota={jest.fn()} />,
    )
    const panel = within(screen.getByTestId('consola-panel'))
    expect(panel.queryByRole('button', { name: '¡Llegué!' })).toBeNull()
    const boton = panel.getByRole('button', { name: 'Entregar' })
    expect(estilo(boton).minHeight ?? estilo(boton).height).toBe(72)
    fireEvent.press(boton)
    expect(onLlegue).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
  })

  it.each([[390, 'column', 0], [1100, 'row', 1]] as const)('a %i px, el pie fijo lleva «Parada 1 de 2», «Ir» y «¡Llegué!» a la altura de siempre, con el inset una sola vez', (ancho, direccion, columnas) => {
    mockAncho.mockReturnValue(ancho)
    const fns = { onLlegue: jest.fn(), onComoLlegar: jest.fn(), onLlamar: jest.fn(), onNota: jest.fn(), onViaje: jest.fn() }
    render(
      <HojaDeRutaVista resumen={resumenRuta([p('a', 1), p('b', 2)])} soloLectura={false} puedeReportar puedeLlamar={() => true} notaCargando={false}
        onLlegue={fns.onLlegue} onComoLlegar={fns.onComoLlegar} onLlamar={fns.onLlamar} onNota={fns.onNota}
        pie={<Button size="xl" label="Cerrar viaje" onPress={fns.onViaje} />} />,
    )
    const panel = screen.getByTestId('consola-panel')
    expect(screen.queryAllByTestId('consola-dos-columnas')).toHaveLength(columnas)
    // Phone: stacked and full width. Landscape tablet: side by side.
    let fila = within(panel).getByRole('button', { name: '¡Llegué!' }).parent
    while (fila && !estilo(fila).flexDirection) fila = fila.parent
    expect(fila && estilo(fila).flexDirection).toBe(direccion)
    const contenido = within(panel).getByTestId('consola-panel-contenido')
    expect(estilo(contenido).paddingBottom).toBe(space[4] + 34)
    expect(within(panel).getByText('Parada 1 de 2')).toBeTruthy()
    for (const nombre of ['Cómo llegar', '¡Llegué!', 'Cerrar viaje']) {
      const boton = within(panel).getByRole('button', { name: nombre })
      expect(estilo(boton).minHeight ?? estilo(boton).height).toBe(72)
      fireEvent.press(boton)
    }
    expect(fns.onComoLlegar).toHaveBeenCalledTimes(1)
    expect(fns.onLlegue).toHaveBeenCalledTimes(1)
    expect(fns.onViaje).toHaveBeenCalledTimes(1)
    fireEvent.press(screen.getByRole('button', { name: 'Llamar' }))
    fireEvent.press(screen.getByRole('button', { name: 'Nota de entrega' }))
    expect(fns.onLlamar).toHaveBeenCalledTimes(1)
    expect(fns.onNota).toHaveBeenCalledTimes(1)
    // The panel is fixed: it is not part of the scrolled list.
    expect(within(screen.UNSAFE_getByType(ScrollView)).queryByTestId('consola-panel')).toBeNull()
  })

  it('las filas que siguen son tarjetas planas: radio de tarjeta y sin borde', () => {
    render(<HojaDeRutaVista resumen={resumenRuta([p('a', 1), p('b', 2)])} soloLectura={false} puedeReportar puedeLlamar={() => true} notaCargando={false}
      onLlegue={jest.fn()} onComoLlegar={jest.fn()} onLlamar={jest.fn()} onNota={jest.fn()} />)
    const fila = estilo(screen.getByLabelText('Parada 2: Calle b'))
    expect(fila.borderRadius).toBe(radii.tarjetaPlana)
    expect(fila.borderWidth ?? 0).toBe(0)
  })
})
