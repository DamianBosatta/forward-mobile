import React from 'react'
import { Text } from 'react-native'
import { render, screen, within } from '@testing-library/react-native'
import { TopBar } from '../TopBar'
import { conTema, TEMAS } from '../__testing__/tema'

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))

describe.each(TEMAS)('TopBar with the section action (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('keeps the title header, the subtitle and the save state visible beside the action', () => {
    render(<TopBar title="Clientes" subtitle="Mi cartera" syncLabel="Guardado" accion={<Text>ACCION</Text>} />)
    expect(screen.getByRole('header', { name: 'Clientes' })).toBeTruthy()
    expect(screen.getByText('Mi cartera')).toBeTruthy()
    expect(screen.getByText('Guardado')).toBeTruthy()
    expect(within(screen.getByTestId('topbar-accion')).getByText('ACCION')).toBeTruthy()
  })

  it('draws no action slot without an action', () => {
    render(<TopBar title="Clientes" subtitle="Mi cartera" />)
    expect(screen.queryByTestId('topbar-accion')).toBeNull()
  })
})
