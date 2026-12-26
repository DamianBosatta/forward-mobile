import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { themeColors } from '@/libs/theme'
import { AvisoFila } from '../AvisoFila'

const aviso = { tipo: 'Desconocido', titulo: 'Venta autorizada', mensaje: 'Lista', leida: false, severidad: 'Info' } as never
const destino = { tipo: 'ruta', etiqueta: 'Ver venta' } as never

describe.each(TEMAS)('fila de aviso, dirección C (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('"Sin leer" se marca con punto y texto, sin el verde de marca', () => {
    render(<AvisoFila aviso={aviso} destino={destino} cuando="10:42" onPress={jest.fn()} />)
    expect(estilo(screen.getByText(' · Sin leer'))).toMatchObject({ color: c.text })
    expect(screen.queryByText(/●/)).toBeNull()
    const punto = screen.getByTestId('punto-sin-leer', { includeHiddenElements: true })
    expect(estilo(punto).backgroundColor).toBe(c.text)
    expect(punto.props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no' })
    expect(estilo(screen.getByLabelText('Venta autorizada, sin leer'))).toMatchObject({ borderColor: c.borderStrong, backgroundColor: c.surfaceAlt })
  })

  it.each(['fila', 'tarjeta'] as const)('el enlace tiene un solo color (%s)', (variante) => {
    render(<AvisoFila aviso={aviso} destino={destino} cuando="10:42" onPress={jest.fn()} variante={variante} />)
    expect(estilo(screen.getByText('Ver venta')).color).toBe(c.brandInk)
  })
})
