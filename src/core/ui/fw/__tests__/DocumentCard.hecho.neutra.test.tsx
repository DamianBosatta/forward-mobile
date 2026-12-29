import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '../__testing__/tema'
import { DocumentCard } from '../DocumentCard'
import { chipForEstado } from '../estadoChip'

const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
const conAncho = (width: number) => mockDims.mockReturnValue({ width, height: 800, scale: 2, fontScale: 1 })

const datos = {
  numero: 'A00030', vendedor: 'Lucía Benítez', direccion: 'Av. Constitución 4120', nombre: 'Almacén La Loma',
  hora: '12:40', detalle: 'Saldo $ 134.400,00', importe: 134400,
}
const DATOS_A_LA_VISTA = ['A00030 · Lucía Benítez', 'Av. Constitución 4120', 'Almacén La Loma', '12:40 · Saldo $ 134.400,00', '$ 134.400,00', 'Entregado']

describe.each(TEMAS)('DocumentCard, "hecho" mark (%s)', (tema) => {
  beforeEach(() => { conTema(tema); conAncho(390) })

  it.each([
    ['venta', 'Entregada', false],
    ['venta', 'Entregada', true],
    ['compra', 'Entregado', false],
    ['compra', 'Entregado', true],
  ] as const)('%s %s (plano %s) carries the green circle', (tipo, estado, plano) => {
    const chip = chipForEstado(tipo, estado)!
    render(<DocumentCard {...datos} plano={plano} chip={chip} onPress={jest.fn()} />)
    expect(estilo(screen.getByTestId('chip-marca-hecho', { includeHiddenElements: true })).backgroundColor).toBe(themeColors[tema].hechoFill)
    expect(screen.getByText(chip.label)).toBeTruthy()
  })

  it.each([
    ['venta', 'Confirmada', false],
    ['venta', 'Anulada', true],
    ['compra', 'NotaPedido', false],
    ['compra', 'Cancelada', true],
  ] as const)('%s %s (plano %s) has no mark', (tipo, estado, plano) => {
    const chip = chipForEstado(tipo, estado)!
    render(<DocumentCard {...datos} plano={plano} chip={chip} onPress={jest.fn()} />)
    expect(screen.getByText(chip.label)).toBeTruthy()
    expect(screen.queryByTestId('chip-marca-hecho', { includeHiddenElements: true })).toBeNull()
  })

  it.each([[360, 2], [390, 1]])('at %s dp the header may take %s line(s), and the row keeps every datum', (ancho, lineas) => {
    conAncho(ancho)
    render(<DocumentCard {...datos} chip={chipForEstado('venta', 'Entregada')} onPress={jest.fn()} />)
    expect(screen.getByText('A00030 · Lucía Benítez').props.numberOfLines).toBe(lineas)
    for (const texto of DATOS_A_LA_VISTA) expect(screen.getByText(texto)).toBeTruthy()
  })
})
