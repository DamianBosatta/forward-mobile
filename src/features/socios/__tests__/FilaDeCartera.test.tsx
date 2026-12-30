import React from 'react'
import { Text } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { formatImporte as $ } from '@/core/ui/fw'
import { space, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { FilaDeCartera } from '../components/FilaDeCartera'

type Props = React.ComponentProps<typeof FilaDeCartera>
const fns = { onPress: jest.fn(), onMenu: jest.fn(), onSinTelefono: jest.fn() }
const fila = (extra: Partial<Props> = {}) => (
  <FilaDeCartera
    testID="fila"
    titulo="Av. Los Aromos 3200"
    linea2="Don Julio · Mar del Plata"
    nombre="Don Julio"
    saldo={{ palabra: 'Me debe', monto: 89400 }}
    {...fns}
    {...extra}
  />
)

describe.each(TEMAS)('FilaDeCartera (%s)', (modo) => {
  beforeEach(() => { conTema(modo); jest.clearAllMocks() })

  it('muestra título, segunda línea, palabra, importe, vendedor y lo que venga de extra', async () => {
    await render(fila({ vendedor: 'Valeria', extra: <Text>Faltan datos</Text>, detalleAccesible: 'faltan datos' }))
    for (const t of ['Av. Los Aromos 3200', 'Don Julio · Mar del Plata', 'Me debe', $(89400), 'Vende: Valeria', 'Faltan datos']) expect(screen.getByText(t)).toBeTruthy()
    expect(screen.getByRole('button', { name: `Av. Los Aromos 3200, Don Julio · Mar del Plata, Vende: Valeria, Me debe ${$(89400)}, faltan datos` })).toBeTruthy()
    expect(estilo(screen.getByTestId('fila')).backgroundColor).toBe(themeColors[modo].surface)
  })

  it('tocar la fila la abre; WhatsApp y los tres puntos no la abren', async () => {
    await render(fila())
    await fireEvent.press(screen.getByRole('button', { name: 'Más acciones de Don Julio' }))
    expect(fns.onMenu).toHaveBeenCalledTimes(1)
    await fireEvent.press(screen.getByRole('button', { name: /WhatsApp a Don Julio/ }))
    expect(fns.onSinTelefono).toHaveBeenCalledTimes(1)
    expect(fns.onPress).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByText('Av. Los Aromos 3200'))
    expect(fns.onPress).toHaveBeenCalledTimes(1)
  })

  it('el vencido aparece solo si es un número mayor que 0', async () => {
    const vista = await render(fila({ vencido: 45000 }))
    expect(screen.getByText(`Vencido ${$(45000)}`)).toBeTruthy()
    for (const vencido of [0, null, undefined, -10]) {
      await vista.rerender(fila({ vencido }))
      expect(screen.queryByText(/Vencido/)).toBeNull()
    }
  })

  it('el saldo reservado dice el texto y ningún importe, tampoco vencido', async () => {
    await render(fila({ saldo: { reservado: 'Cliente de otro vendedor' }, vencido: 45000 }))
    expect(screen.getByText('Cliente de otro vendedor')).toBeTruthy()
    expect(screen.queryByText(/\$/)).toBeNull()
  })

  it('sin saldo que mostrar no pinta ni palabra ni 0', async () => {
    await render(fila({ saldo: null }))
    expect(screen.queryByText(/\$|Me debe|Al día/)).toBeNull()
  })

  it('al día va sin importe', async () => {
    await render(fila({ saldo: { palabra: 'Al día', monto: 0 } }))
    expect(screen.getByText('Al día')).toBeTruthy()
    expect(screen.queryByText(/\$/)).toBeNull()
  })

  it('marca la elegida para el lector', async () => {
    await render(fila({ seleccionado: true }))
    expect(screen.getByRole('button', { name: /^Av\./ }).props.accessibilityState).toMatchObject({ selected: true })
  })

  it.each([true, false])('elegida (%s): relleno suave y barra a la izquierda, sin recuadro ni salto del texto', async (seleccionado) => {
    const c = themeColors[modo]
    await render(fila({ seleccionado }))
    const caja = estilo(screen.getByTestId('fila'))
    expect(caja.backgroundColor).toBe(seleccionado ? c.surfaceAlt : c.surface)
    expect(caja.borderWidth ?? 0).toBe(0)
    expect(estilo(screen.getByRole('button', { name: /^Av\./ })).padding).toBe(space[4])
    expect(estilo(screen.getByRole('button', { name: 'WhatsApp a Don Julio, sin teléfono' })).backgroundColor).toBe(seleccionado ? c.surface : c.surfaceAlt)
    const barra = screen.queryByTestId('barra-elegida')
    if (seleccionado) expect(estilo(barra!)).toMatchObject({ position: 'absolute', left: 0, top: 0, bottom: 0, width: space[1], backgroundColor: c.text })
    else expect(barra).toBeNull()
  })
})
