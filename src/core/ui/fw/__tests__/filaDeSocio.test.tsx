import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import { GROSOR_CONTORNO, marcaDeContorno, radii, space, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '../__testing__/tema'
import { FilaDeSocio } from '../FilaDeSocio'

describe('FilaDeSocio', () => {
  it('con onPress es un botón que responde al toque', async () => {
    const onPress = jest.fn()
    render(<FilaDeSocio titulo="Molinos SA" accessibilityLabel="Molinos SA" onPress={onPress} />)
    await userEvent.press(screen.getByRole('button', { name: 'Molinos SA' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('sin onPress es una fila de solo lectura: no es un botón y muestra título, derecha y línea 2', () => {
    render(<FilaDeSocio titulo="Molinos SA" derecha={<>{'$ 10'}</>} linea2="CUIT 30-1-2" accessibilityLabel="Molinos SA, le debés $ 10" />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByLabelText('Molinos SA, le debés $ 10')).toBeTruthy()
    expect(screen.getByText('Molinos SA')).toBeTruthy()
    expect(screen.getByText('CUIT 30-1-2')).toBeTruthy()
  })

  it('chevron muestra la flecha al final; sin la prop no hay flecha', () => {
    const { rerender } = render(<FilaDeSocio titulo="Molinos SA" accessibilityLabel="Molinos SA" onPress={jest.fn()} />)
    expect(screen.queryByTestId('fila-de-socio-chevron')).toBeNull()
    rerender(<FilaDeSocio titulo="Molinos SA" accessibilityLabel="Molinos SA" onPress={jest.fn()} chevron />)
    expect(screen.getAllByTestId('fila-de-socio-chevron').length).toBeGreaterThan(0)
  })

  it('el título es de una línea por defecto y admite más con lineasTitulo', () => {
    const { rerender } = render(<FilaDeSocio titulo="Av. del Valle 89" accessibilityLabel="x" onPress={jest.fn()} />)
    expect(screen.getByText('Av. del Valle 89').props.numberOfLines).toBe(1)
    rerender(<FilaDeSocio titulo="Av. del Valle 89" accessibilityLabel="x" onPress={jest.fn()} lineasTitulo={2} />)
    expect(screen.getByText('Av. del Valle 89').props.numberOfLines).toBe(2)
  })
})

describe.each(TEMAS)('FilaDeSocio elegida, tema %s (S4)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))
  afterAll(() => conTema('light'))
  const fila = (seleccionado: boolean) => {
    const { unmount } = render(<FilaDeSocio titulo="Molinos SA" accessibilityLabel="Molinos SA" onPress={jest.fn()} seleccionado={seleccionado} />)
    const e = estilo(screen.getByRole('button'))
    unmount()
    return e
  }
  /** Lo que ocupa cada lado: borde más relleno. */
  const lados = (e: ReturnType<typeof fila>) => [
    Number(e.borderTopWidth ?? e.borderWidth ?? 0) + Number(e.paddingTop ?? e.paddingVertical ?? 0),
    Number(e.borderBottomWidth ?? e.borderWidth ?? 0) + Number(e.paddingBottom ?? e.paddingVertical ?? 0),
    Number(e.borderLeftWidth ?? e.borderWidth ?? 0) + Number(e.paddingLeft ?? 0),
    Number(e.borderRightWidth ?? e.borderWidth ?? 0) + Number(e.paddingRight ?? 0),
  ]

  it('lleva el contorno grueso en el color del texto, sin relleno', () => {
    expect(fila(true)).toMatchObject({ ...marcaDeContorno(c, true, c.surface), borderRadius: radii.contorno, borderBottomWidth: GROSOR_CONTORNO, borderBottomColor: c.text })
  })

  it('sin elegir queda como siempre: superficie y solo la línea de abajo', () => {
    expect(fila(false)).toMatchObject({ ...marcaDeContorno(c, false, c.surface), borderBottomWidth: 1, borderBottomColor: c.border })
    expect(fila(false).borderRadius).toBeUndefined()
  })

  it('elegirla no mueve el contenido', () => {
    expect(lados(fila(true))).toEqual([space[3], space[3] + 1, space[4], space[2]])
    expect(lados(fila(false))).toEqual([space[3], space[3] + 1, space[4], space[2]])
  })
})
