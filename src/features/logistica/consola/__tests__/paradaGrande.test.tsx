import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { themeColors } from '@/libs/theme'
import type { ParadaDto } from '@/libs/api-client/types'
import { ParadaGrande } from '../ParadaGrande'

const parada = { id: 'p1', orden: 1, ventaId: 'v', clienteNombre: 'Abel', direccion: 'Calle 1 123', telefono: '1', cantidadBultos: 2, montoTotal: 100, latitud: 0, longitud: 0, estado: 1 } as unknown as ParadaDto
const props = { parada, numero: 1, total: 3, puedeLlamar: true, notaCargando: false, onLlamar: jest.fn(), onNota: jest.fn() }

describe.each(['light', 'dark'] as const)('ParadaGrande (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('MD-1: the address is the largest line and the client name goes below it, smaller', () => {
    render(<ParadaGrande {...props} />)
    const direccion = estilo(screen.getByText('Calle 1 123'))
    const cliente = estilo(screen.getByText('Abel'))
    expect(direccion.fontSize).toBeGreaterThan(cliente.fontSize as number)
    const orden = JSON.stringify(screen.toJSON())
    expect(orden.indexOf('Calle 1 123')).toBeLessThan(orden.indexOf('Abel'))
  })

  it('MD-3: the shortcuts are filled buttons without a border, at least 56 tall', () => {
    render(<ParadaGrande {...props} />)
    for (const nombre of ['Llamar', 'Nota de entrega']) {
      const e = estilo(screen.getByLabelText(nombre))
      expect(e.borderWidth).toBeUndefined()
      expect(e.backgroundColor).toBe(themeColors[tema].surfaceAlt)
      expect(e.minHeight).toBeGreaterThanOrEqual(56)
    }
  })

  it('the next stop is flat and its destination text reads on the green block', () => {
    render(<ParadaGrande {...props} />)
    const c = themeColors[tema]
    expect(estilo(screen.getByLabelText('Próxima parada')).backgroundColor).toBeUndefined()
    for (const texto of ['Calle 1 123', 'Abel']) expect(estilo(screen.getByText(texto)).color).toBe(c.onHecho)
  })

  it('the shortcuts sit below the address and the name, and still fire their handlers', () => {
    render(<ParadaGrande {...props} />)
    const orden = JSON.stringify(screen.toJSON())
    expect(orden.indexOf('Abel')).toBeLessThan(orden.indexOf('"Llamar"'))
    expect(orden.indexOf('"Llamar"')).toBeLessThan(orden.indexOf('"Nota de entrega"'))
    fireEvent.press(screen.getByLabelText('Llamar'))
    fireEvent.press(screen.getByLabelText('Nota de entrega'))
    expect(props.onLlamar).toHaveBeenCalled()
    expect(props.onNota).toHaveBeenCalled()
  })
})
