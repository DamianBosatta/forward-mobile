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

  it('MD-3: the shortcuts have a 2 px strong border so they read on the neutral card', () => {
    render(<ParadaGrande {...props} />)
    for (const nombre of ['Llamar', 'Nota de entrega']) {
      const e = estilo(screen.getByLabelText(nombre))
      expect(e.borderWidth).toBe(2)
      expect(e.borderColor).toBe(themeColors[tema].borderStrong)
    }
  })

  it('the next stop is a neutral card with a fine line and its text in the text colour', () => {
    render(<ParadaGrande {...props} />)
    const c = themeColors[tema]
    expect(estilo(screen.getByLabelText('Próxima parada'))).toMatchObject({ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border })
    for (const texto of ['Calle 1 123', 'Abel']) expect(estilo(screen.getByText(texto)).color).toBe(c.text)
  })

  it('the shortcuts sit right below the stop pill and above the address, and still fire their handlers', () => {
    render(<ParadaGrande {...props} />)
    const orden = JSON.stringify(screen.toJSON())
    const pastilla = orden.indexOf('Parada 1 de 3')
    const llamar = orden.indexOf('"Llamar"')
    const nota = orden.indexOf('"Nota de entrega"')
    const direccion = orden.indexOf('Calle 1 123')
    expect(pastilla).toBeLessThan(llamar)
    expect(llamar).toBeLessThan(nota)
    expect(nota).toBeLessThan(direccion)
    fireEvent.press(screen.getByLabelText('Llamar'))
    expect(props.onLlamar).toHaveBeenCalled()
  })
})
