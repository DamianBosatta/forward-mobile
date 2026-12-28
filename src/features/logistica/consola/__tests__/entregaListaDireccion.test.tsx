import React from 'react'
import { render, screen, within } from '@testing-library/react-native'
import type { ParadaDto } from '@/libs/api-client/types'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { EntregaLista } from '../EntregaLista'

afterEach(() => conTema('light'))

const parada = (direccion: string) => ({ id: 'p1', orden: 1, ventaId: 'v', clienteNombre: 'Almacén Abel', direccion, telefono: '1', cantidadBultos: 1, montoTotal: 100, latitud: 0, longitud: 0, estado: 1 }) as unknown as ParadaDto

const mostrar = (direccion: string) =>
  render(
    <EntregaLista parada={parada(direccion)} cobrado={0} piezas={1} hechas={1} total={1} siguiente={null}
      onSiguiente={jest.fn()} onDeposito={jest.fn()} onTermine={jest.fn()} onCerrar={jest.fn()} />,
  )

describe.each(TEMAS)('"Entrega lista" names the delivery by its address (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('address first and the name on its own line below', () => {
    mostrar('Calle 1 123')
    const textos = within(screen.getByTestId('entrega-hecha')).getAllByText(/Calle 1 123|Almacén Abel/).map((t) => t.props.children)
    expect(textos).toEqual(['Calle 1 123', 'Almacén Abel'])
  })

  it('without an address the name appears once', () => {
    mostrar('')
    expect(within(screen.getByTestId('entrega-hecha')).getAllByText('Almacén Abel')).toHaveLength(1)
  })
})
