import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { FileText } from 'lucide-react-native'
import { BottomBar, MontoProtagonista, Segmented, TopBar } from '../index'
import { DIAMETRO_NUEVA_VENTA } from '../NuevaVentaCentral'
import { TEMAS, conTema } from '../__testing__/tema'

afterEach(() => conTema('light'))

// With a large system font, content must wrap or shrink instead of being clipped or splitting the title.
describe.each(TEMAS)('layout con letra grande (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('TopBar: the title stays on one line and the saved state goes under it', () => {
    render(<TopBar title="Nueva venta" syncLabel="Borrador guardado" />)
    expect(screen.getByText('Nueva venta').props.numberOfLines).toBe(1)
    expect(screen.getByText('Borrador guardado')).toBeTruthy()
  })

  it('Segmented: options wrap to another row instead of overflowing', () => {
    render(<Segmented accessibilityLabel="Entrega" options={[{ value: 'a', label: 'Logística' }, { value: 'b', label: 'Retiro en el local' }]} value="a" onChange={jest.fn()} />)
    expect(StyleSheet.flatten(screen.getByLabelText('Entrega', { exact: true, hidden: true }).props.style).flexWrap).toBe('wrap')
  })

  it('BottomBar: labels shrink to fit and the centre slot reserves the width of the round button', () => {
    render(<BottomBar items={[{ key: 'a', label: 'Clientes', icon: FileText, onPress: jest.fn() }, { key: 'b', label: 'Cobros', icon: FileText, onPress: jest.fn() }]} center={<></>} />)
    const label = screen.getByText('Clientes')
    expect(label.props.adjustsFontSizeToFit).toBe(true)
    expect(label.props.numberOfLines).toBe(1)
    expect(StyleSheet.flatten(screen.getByTestId('barra-centro').props.style).width).toBe(DIAMETRO_NUEVA_VENTA)
  })
})

describe.each(TEMAS)('MontoProtagonista (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('keeps an amount on one line and shrinks it to fit', () => {
    render(<MontoProtagonista color="#000">$ 2.959.747,20</MontoProtagonista>)
    expect(screen.getByText('$ 2.959.747,20').props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.5 })
  })
})
