import React from 'react'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { ALTO_DE_PASTILLA, marcaDePastilla, radii, themeColors } from '@/libs/theme'
import { cajaDe, conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { FiltrosDeVentas } from '../../components/FiltrosDeVentas'

describe.each(TEMAS)('sales filters, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  const montar = (estado: 'todos' | 'Entregada', onBusqueda = jest.fn()) => render(
    <FiltrosDeVentas busqueda="" onBusqueda={onBusqueda} estado={estado} onEstado={jest.fn()} periodo="30d" onPeriodo={jest.fn()} />,
  )

  it('search is the shared pill, with its visible label and the same accessible name', async () => {
    const onBusqueda = jest.fn()
    montar('todos', onBusqueda)
    expect(screen.getByText('Buscar')).toBeTruthy()
    const campo = screen.getByLabelText('Buscar')
    expect(cajaDe(campo)).toMatchObject({ borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt, minHeight: 56 })
    await userEvent.type(campo, 'a')
    expect(onBusqueda).toHaveBeenCalledWith('a')
  })

  it.each([['todos', false, 'Filtros'], ['Entregada', true, 'Filtros, 1 activo']] as const)(
    'the filters button is a pill, filled only with active filters (%s)', (estado, activo, nombre) => {
      montar(estado)
      const marca = marcaDePastilla(c, activo)
      const boton = screen.getByRole('button', { name: nombre })
      expect(estilo(boton)).toMatchObject({ ...marca.caja, borderRadius: radii.pastilla })
      expect(estilo(within(boton).getByText(/^Filtros/)).color).toBe(marca.texto)
    })

  it('the state options are pills; the chosen one is filled and ticked', async () => {
    montar('Entregada')
    await userEvent.press(screen.getByRole('button', { name: 'Filtros, 1 activo' }))
    for (const [nombre, elegido] of [['Entregado', true], ['Anulado', false]] as const) {
      const radio = screen.getByRole('radio', { name: nombre })
      const marca = marcaDePastilla(c, elegido)
      expect(estilo(radio)).toMatchObject({ ...marca.caja, borderRadius: radii.pastilla, minHeight: ALTO_DE_PASTILLA })
      expect(estilo(within(radio).getByText(nombre)).color).toBe(marca.texto)
      expect(within(radio).queryByTestId('estado-tilde', { includeHiddenElements: true }) !== null).toBe(elegido)
    }
  })
})
