import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { Plus, ShoppingCart } from 'lucide-react-native'
import { PastillaDeBarra } from '@/src/components/layout/AccionPrincipalFab'
import { Fab } from '../Fab'
import { TEMAS, conTema } from '../__testing__/tema'

afterEach(() => conTema('light'))

describe.each(TEMAS)('Fab que no es "Nueva venta" (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it.each([
    ['botón flotante', <Fab key="fab" label="Nuevo proveedor" accessibilityLabel="Nuevo proveedor" onPress={jest.fn()} />],
    ['pastilla de barra', <PastillaDeBarra key="pastilla" label="Nuevo proveedor" onPress={jest.fn()} />],
  ])('%s sin ícono propio sigue dibujando el "+"', (_, boton) => {
    render(boton)
    expect(screen.UNSAFE_getByType(Plus)).toBeTruthy()
    expect(screen.UNSAFE_queryByType(ShoppingCart)).toBeNull()
  })
})
