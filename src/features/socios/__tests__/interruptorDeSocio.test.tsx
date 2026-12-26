import React from 'react'
import { Switch } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { contraste } from '@/core/ui/fw/__testing__/contraste'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { InterruptorDeSocio } from '../components/InterruptorDeSocio'

afterEach(() => conTema('light'))

describe.each(TEMAS)('dirección C (%s)', (tema) => {
  it('el interruptor apagado se distingue de su riel (3:1)', () => {
    conTema(tema)
    render(<InterruptorDeSocio label="Alta provisoria" ayuda="Se completa después" valor={false} onChange={jest.fn()} />)
    const sw = screen.UNSAFE_getByType(Switch)
    expect(contraste(sw.props.thumbColor, sw.props.trackColor.false)).toBeGreaterThanOrEqual(3)
    // iOS pinta la pista apagada con `ios_backgroundColor`, no con `trackColor.false`.
    expect(sw.props.ios_backgroundColor).toBe(sw.props.trackColor.false)
  })
})
