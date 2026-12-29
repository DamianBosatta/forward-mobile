import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { EntregaLista } from '../EntregaLista'

const PARADA = { id: 'p1', clienteNombre: 'Abel', direccion: 'Tarantino 1898' } as never

describe.each(TEMAS)('EntregaLista: hecho y lo que sigue (S8), tema %s', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('la tarjeta y los puntos hechos van en el verde de "hecho" con tilde; el que sigue, con contorno de elegido', () => {
    render(<EntregaLista parada={PARADA} cobrado={1000} piezas={2} hechas={1} total={3} siguiente={null} onSiguiente={jest.fn()} onCerrar={jest.fn()} onTermine={jest.fn()} />)
    expect(estilo(screen.getByTestId('entrega-hecha')).backgroundColor).toBe(c.hechoFill)
    expect(estilo(screen.getByText('Entrega lista')).color).toBe(c.onHecho)
    const [hecho, actual, pendiente] = screen.getAllByTestId('punto-de-avance')
    expect(estilo(hecho).backgroundColor).toBe(c.hechoFill)
    expect(hecho.findAll((n) => n.props.color === c.onHecho).length).toBeGreaterThan(0)
    expect(estilo(actual)).toMatchObject({ backgroundColor: 'transparent', borderColor: c.text, borderWidth: 2 })
    expect(estilo(pendiente)).toMatchObject({ backgroundColor: 'transparent', borderColor: c.borderStrong })
  })

  it('el avance se lee en paradas, igual que en la hoja de ruta', () => {
    render(<EntregaLista parada={PARADA} cobrado={1000} piezas={2} hechas={1} total={3} siguiente={null} onSiguiente={jest.fn()} onCerrar={jest.fn()} onTermine={jest.fn()} />)
    expect(screen.getByText('1 de 3 paradas')).toBeTruthy()
    expect(screen.getByLabelText('Paradas hechas')).toBeTruthy()
  })
})
