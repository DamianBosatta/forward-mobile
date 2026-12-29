import React from 'react'
import { Text } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, cajaDe, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { BloqueCargando, CifraDeInicio, FilaDeInicio, HeroCargando, ListaEnTarjeta, TarjetaDeTexto } from '../components/PiezasDeInicio'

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

describe('CifraDeInicio', () => {
  // Tablet vertical: media pantalla no alcanza para la etiqueta y un importe largo en el mismo renglón.
  it('el importe baja de renglón cuando no entra, sin partir la etiqueta, y queda a la derecha', () => {
    render(<CifraDeInicio testID="cifra" etiqueta="Vendido en diciembre" valor="$ 3.420.000,00" />)
    expect(screen.getByLabelText('Vendido en diciembre: $ 3.420.000,00')).toBeTruthy()
    expect(estilo(screen.getByTestId('cifra'))).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center' })
    expect(estilo(screen.getByTestId('cifra-textos'))).toMatchObject({ flexGrow: 1, flexBasis: 'auto', maxWidth: '100%' })
    expect(estilo(screen.getByTestId('cifra-textos')).flexShrink).toBeUndefined()
    expect(estilo(screen.getByText('$ 3.420.000,00'))).toMatchObject({ textAlign: 'right', marginLeft: 'auto' })
  })

  it('las demás filas de Inicio siguen en un renglón', () => {
    render(<FilaDeInicio testID="fila" titulo="Pedidos pendientes" derecha={<Text>3</Text>} />)
    expect(estilo(screen.getByTestId('fila')).flexWrap).toBeUndefined()
    expect(estilo(screen.getByTestId('fila-textos'))).toMatchObject({ flex: 1, minWidth: 0 })
  })
})
