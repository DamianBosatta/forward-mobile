import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { RenglonDeStock, RenglonSinCantidades } from '../components/RenglonDeStock'
import { TotalesDeStock } from '../components/TotalesDeStock'
import { nivelDeStock, textoNivelDeStock, textoReservadasDeRenglon } from '../lib/stock-presentacion'

jest.mock('../hooks/useValorDelStockACosto', () => ({ useValorDelStockACosto: () => ({ data: undefined, isError: false, error: null, dataUpdatedAt: 0 }) }), { virtual: true })

const item = (o: object) => ({ id: 'a', producto: 'Make Lavajean', codigoPropio: 'P1', cantidadDisponible: 8, cantidadReservada: 6, stockMinimo: 24, enAlerta: true, ...o }) as never

describe('reglas de nivel de stock', () => {
  it('hay / poco / sin con su texto', () => {
    expect(nivelDeStock({ cantidadDisponible: 50, enAlerta: false })).toBe('hay')
    expect(nivelDeStock({ cantidadDisponible: 8, enAlerta: true })).toBe('poco')
    expect(nivelDeStock({ cantidadDisponible: 0, enAlerta: true })).toBe('sin')
    expect(textoNivelDeStock('hay', 24)).toBe('Hay stock')
    expect(textoNivelDeStock('poco', 24)).toBe('Poco stock · mínimo 24')
    expect(textoNivelDeStock('sin', 24)).toBe('Sin stock · mínimo 24')
    expect(textoReservadasDeRenglon(0)).toBe('sin reservas')
    expect(textoReservadasDeRenglon(1)).toBe('1 reservada')
    expect(textoReservadasDeRenglon(6)).toBe('6 reservadas')
  })
})

describe.each(['light', 'dark'] as const)('RenglonDeStock (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  it('con cantidades: estado, unidades y reservadas; al tocarlo abre el detalle', async () => {
    const onPress = jest.fn()
    render(<RenglonDeStock item={item({})} onPress={onPress} />)
    expect(screen.getByText('Poco stock · mínimo 24')).toBeTruthy()
    expect(screen.getByText('unidades')).toBeTruthy()
    expect(screen.getByText('6 reservadas')).toBeTruthy()
    await userEvent.press(screen.getByTestId('renglon-stock-a'))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('sin la capacidad: solo Hay stock / Sin stock, sin números y sin tocar', () => {
    render(<><RenglonSinCantidades nombre="A" codigo="P1" hayStock /><RenglonSinCantidades nombre="B" codigo="P2" hayStock={false} /></>)
    expect(screen.getByLabelText('A, P1, Hay stock')).toBeTruthy()
    expect(screen.getByLabelText('B, P2, Sin stock')).toBeTruthy()
    expect(screen.queryByText('unidades')).toBeNull()
    expect(screen.queryByText(/reserv|mínimo/)).toBeNull()
  })
})

describe('contadores del teléfono', () => {
  beforeEach(() => conTema('light'))
  it('tocar "bajo mínimo" filtra y volver a tocarlo suelta el filtro', async () => {
    const onCambiar = jest.fn()
    const filtros = { estados: [] } as never
    render(<TotalesDeStock resumen={{ totales: { articulos: 10, conStock: 6, enAlerta: 3, sinStock: 1 } } as never} conError={false} vista="lista" valorCosto={null} contadores={{ filtros, onCambiar }} />)
    await userEvent.press(screen.getByLabelText('bajo mínimo: 3'))
    expect(onCambiar).toHaveBeenCalledWith(expect.objectContaining({ estados: ['EnAlerta'] }))
    expect(screen.getByLabelText('productos: 10')).toBeTruthy()
    expect(screen.getByLabelText('sin stock: 1')).toBeTruthy()
  })
})
