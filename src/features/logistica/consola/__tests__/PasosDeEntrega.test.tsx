import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { fondoElegido, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { PasosDeEntrega } from '../PasosDeEntrega'

it.each(TEMAS)('el paso actual se distingue del fondo y de los demás (%s)', (tema) => {
  conTema(tema)
  const c = themeColors[tema]
  render(<PasosDeEntrega numero={2} total={3} />)
  const [hecho, actual, falta] = screen.getByTestId('pasos-de-entrega', { includeHiddenElements: true }).children.map((s) => estilo(s as never))
  expect(hecho).toMatchObject(fondoElegido(c, false, c.success))
  expect(actual).toMatchObject(fondoElegido(c, true))
  expect(falta).toMatchObject(fondoElegido(c, false, c.surfaceAlt))
})
