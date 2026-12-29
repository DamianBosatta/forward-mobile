import React from 'react'
import { Text } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { GROSOR_CONTORNO, marcaDeContorno, radii, space, themeColors } from '@/libs/theme'
import { conTema, estilo } from '../__testing__/tema'
import { FilaProductoCatalogo } from '../FilaProductoCatalogo'

jest.mock('expo-image', () => ({ Image: () => null }))

const fila = (extra: object = {}) => (
  <FilaProductoCatalogo
    testID="fila" productoId="p1" nombre="Shampoo" accessibilityLabel="Shampoo" derechaTestID="der"
    estado={<Text>Hay stock</Text>} derecha={<Text>$ 10</Text>} {...extra}
  />
)

describe.each(['light', 'dark'] as const)('FilaProductoCatalogo borde de stock (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('por defecto (Stock, ventas, compras) no lleva borde de stock', () => {
    render(fila())
    const e = estilo(screen.getByTestId('fila'))
    expect(e.borderWidth).toBeUndefined()
    expect(e.borderColor).toBeUndefined()
  })

  it('con bordeDeStock "hay" va verde y con "sin" va rojo, finos', () => {
    const { rerender } = render(fila({ bordeDeStock: 'hay' }))
    expect(estilo(screen.getByTestId('fila')).borderColor).toBe(themeColors[tema].success)
    expect(estilo(screen.getByTestId('fila')).borderWidth).toBeLessThanOrEqual(1.5)
    rerender(fila({ bordeDeStock: 'sin' }))
    expect(estilo(screen.getByTestId('fila')).borderColor).toBe(themeColors[tema].danger)
  })
})

describe.each(['light', 'dark'] as const)('FilaProductoCatalogo elegida (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  const estiloDe = (extra: object) => {
    const { unmount } = render(fila(extra))
    const e = estilo(screen.getByTestId('fila'))
    unmount()
    return e
  }
  const lados = (e: ReturnType<typeof estiloDe>) => [
    Number(e.borderTopWidth ?? e.borderWidth ?? 0) + Number(e.paddingTop ?? e.paddingVertical ?? 0),
    Number(e.borderBottomWidth ?? e.borderWidth ?? 0) + Number(e.paddingBottom ?? e.paddingVertical ?? 0),
    Number(e.borderLeftWidth ?? e.borderWidth ?? 0) + Number(e.paddingLeft ?? e.paddingHorizontal ?? 0),
  ]

  it('lleva el contorno grueso sin relleno de color', () => {
    expect(estiloDe({ seleccionado: true })).toMatchObject({ ...marcaDeContorno(c, true, c.surface), borderBottomWidth: GROSOR_CONTORNO, borderBottomColor: c.text, borderRadius: radii.entradaDeTexto })
  })

  it.each([undefined, 'hay'])('elegirla no mueve el contenido (bordeDeStock %s)', (bordeDeStock) => {
    expect(lados(estiloDe({ seleccionado: true, bordeDeStock }))).toEqual(lados(estiloDe({ bordeDeStock })))
  })
})

describe('FilaProductoCatalogo radii', () => {
  it('the thumbnail and the stock border use the input radius', () => {
    render(fila({ bordeDeStock: 'hay' }))
    expect(estilo(screen.getByTestId('fila')).borderRadius).toBe(radii.entradaDeTexto)
    let caja = screen.UNSAFE_getByProps({ size: 24 }).parent
    while (caja && estilo(caja).borderRadius === undefined) caja = caja.parent
    expect(estilo(caja!).borderRadius).toBe(radii.entradaDeTexto)
  })
})
