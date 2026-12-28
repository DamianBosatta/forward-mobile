import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { cajaDe } from '@/core/ui/fw/__testing__/tema'
import { BuscadorCartera } from '../components/BuscadorCartera'

it.each([[false, 48], [true, 52]])('the portfolio search is a soft pill without border (large: %s)', (grande, alto) => {
  render(<BuscadorCartera valor="" onCambio={jest.fn()} grande={grande} />)
  const caja = cajaDe(screen.getByLabelText('Buscar cliente'))
  expect(caja).toMatchObject({ height: alto, borderRadius: radii.pastilla, backgroundColor: themeColors.light.surfaceAlt })
  expect(caja.borderWidth).toBeUndefined()
})
