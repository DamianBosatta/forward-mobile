import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import type { ParadaDto } from '@/libs/api-client/types'
import { ParadaGrande } from '../ParadaGrande'

const PARADA = { id: 'p1', orden: 1, ventaId: 'v1', clienteNombre: 'Abel', direccion: 'Calle 1 123', telefono: '1', cantidadBultos: 2, montoTotal: 12100, tipoCobro: 'Contado', montoCobrar: 12100, latitud: 0, longitud: 0, estado: 1, numeroNotaEntrega: 77 } as unknown as ParadaDto

/** Textos y etiquetas en el orden en que salen en pantalla. */
const enOrden = () =>
  screen.UNSAFE_root
    .findAll((n) => typeof n.type === 'string')
    .flatMap((n) => [n.props.accessibilityLabel, typeof n.props.children === 'string' ? n.props.children : null])
    .filter(Boolean) as string[]

describe.each(TEMAS)('ParadaGrande, aspecto neutro (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]
  const montar = () => {
    const onLlamar = jest.fn()
    const onNota = jest.fn()
    render(<ParadaGrande parada={PARADA} numero={1} total={3} puedeLlamar notaCargando={false} onLlamar={onLlamar} onNota={onNota} />)
    return { onLlamar, onNota }
  }

  it('dirección, cliente y piezas van en el bloque verde de "hecho", con su texto', () => {
    montar()
    const bloque = screen.getByTestId('parada-destino')
    expect(estilo(bloque).backgroundColor).toBe(c.hechoFill)
    for (const texto of ['Calle 1 123', 'Abel', 'Piezas 2']) {
      expect(estilo(within(bloque).getByText(texto)).color).toBe(c.onHecho)
    }
  })

  it('dirección y nombre arriba; «Llamar» y «Nota de entrega» debajo, con la misma acción', () => {
    const { onLlamar, onNota } = montar()
    const orden = enOrden()
    const posiciones = ['Calle 1 123', 'Abel', 'Llamar', 'Nota de entrega'].map((t) => orden.indexOf(t))
    expect(posiciones).toEqual([...posiciones].sort((a, b) => a - b))
    expect(posiciones[0]).toBeGreaterThanOrEqual(0)
    // "Parada N de M" moves to the fixed panel.
    expect(screen.queryByText('Parada 1 de 3')).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'Llamar' }))
    fireEvent.press(screen.getByRole('button', { name: 'Nota de entrega' }))
    expect(onLlamar).toHaveBeenCalledTimes(1)
    expect(onNota).toHaveBeenCalledTimes(1)
  })
})
