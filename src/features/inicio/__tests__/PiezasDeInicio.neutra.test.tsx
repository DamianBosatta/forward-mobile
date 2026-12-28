import React from 'react'
import { Text } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, cajaDe, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { BloqueCargando, HeroCargando, ListaEnTarjeta, TarjetaDeTexto } from '../components/PiezasDeInicio'

describe.each(TEMAS)('Home pieces, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('the hero card is flat, without border', () => {
    render(<HeroCargando accessibilityLabel="Cargando" />)
    const e = estilo(screen.getByTestId('hero-cargando'))
    expect(e).toMatchObject({ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana })
    expect(e.borderWidth).toBeUndefined()
    const barras = (screen.getByTestId('hero-cargando').children as { props: { style?: unknown } }[]).map((b) => estilo(b).borderRadius)
    expect(barras).toEqual([radii.entradaDeTexto, radii.entradaDeTexto])
  })

  it('blocks and list cards use the content card radius', () => {
    render(
      <>
        <BloqueCargando accessibilityLabel="Cargando" />
        <ListaEnTarjeta><Text>uno</Text></ListaEnTarjeta>
        <TarjetaDeTexto texto="dos" />
      </>,
    )
    expect(estilo(screen.getByTestId('bloque-cargando')).borderRadius).toBe(radii.tarjetaPlana)
    expect(cajaDe(screen.getByText('uno') as never).borderRadius).toBe(radii.tarjetaPlana)
    expect(cajaDe(screen.getByText('dos') as never).borderRadius).toBe(radii.tarjetaPlana)
  })
})
