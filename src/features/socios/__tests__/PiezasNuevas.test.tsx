import React from 'react'
import { Text } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { Pencil } from 'lucide-react-native'
import { formatImporte as $ } from '@/core/ui/fw'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { Datos, Seccion } from '../components/PiezasDeFicha'
import { HeroSaldo } from '@/features/clientes/components/SaldoDelCliente'

const hero = { saldo: 89400, vencido: 45000, tope: null, disponible: null, accessibilityLabel: 'Me debe', etiqueta: 'Me debe' }

describe.each(TEMAS)('piezas de la ficha (%s)', (modo) => {
  beforeEach(() => conTema(modo))

  it('Seccion sin acción no tiene ningún botón', async () => {
    await render(<Seccion titulo="Contacto"><Text>x</Text></Seccion>)
    expect(screen.getByRole('header', { name: 'Contacto' })).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('Seccion con acción la ofrece junto al título', async () => {
    const editar = jest.fn()
    await render(<Seccion titulo="Contacto" accion={{ label: 'Editar', icono: Pencil, onPress: editar }}><Text>x</Text></Seccion>)
    await fireEvent.press(screen.getByRole('button', { name: 'Editar' }))
    expect(editar).toHaveBeenCalledTimes(1)
  })

  it('Datos muestra solo lo cargado, con una línea entre un dato y el siguiente', async () => {
    await render(<Datos filas={[{ etiqueta: 'Teléfono', valor: ' ' }, { etiqueta: 'Contacto', valor: 'Marta' }, { etiqueta: 'Email', valor: 'm@x.com' }]} />)
    expect(screen.queryByText('Teléfono')).toBeNull()
    const [primera, segunda] = screen.getAllByTestId('fila-de-dato')
    expect(primera).not.toHaveStyle({ borderTopWidth: 1 })
    expect(segunda).toHaveStyle({ borderTopWidth: 1 })
  })

  it('Datos sin nada cargado lo dice', async () => {
    await render(<Datos filas={[{ etiqueta: 'Email', valor: null }]} />)
    expect(screen.getByText('Sin cargar')).toBeTruthy()
  })

  it('HeroSaldo sin las props nuevas queda como antes: sin desglose y con el vencido debajo de la cifra', async () => {
    await render(<HeroSaldo {...hero} diasDeudaMasVieja={3} />)
    expect(screen.queryByText('Cuenta TST')).toBeNull()
    expect(screen.queryByTestId('hero-vencido-arriba')).toBeNull()
    expect(screen.getByText(`Vencido ${$(45000)}`)).toBeTruthy()
    expect(screen.getByText('Deuda más vieja: 3 días')).toBeTruthy()
  })

  it('HeroSaldo con desglose muestra las dos cuentas adentro', async () => {
    await render(<HeroSaldo {...hero} desglose={{ tst: 64400, normal: 25000 }} />)
    expect(screen.getByLabelText(`Cuenta TST: ${$(64400)}`)).toBeTruthy()
    expect(screen.getByLabelText(`Cuenta Normal (con factura): ${$(25000)}`)).toBeTruthy()
  })

  it('HeroSaldo con vencidoArriba lo pone arriba una sola vez, y solo si es mayor que 0', async () => {
    const vista = await render(<HeroSaldo {...hero} vencidoArriba />)
    expect(screen.getByTestId('hero-vencido-arriba')).toBeTruthy()
    expect(screen.getAllByText(`Vencido ${$(45000)}`)).toHaveLength(1)
    await vista.rerender(<HeroSaldo {...hero} vencido={0} vencidoArriba />)
    expect(screen.queryByText(/Vencido/)).toBeNull()
  })
})
