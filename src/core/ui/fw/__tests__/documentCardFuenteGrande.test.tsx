/**
 * MV-08: with a large system font the document card must not cut the number, the user or the delivery date.
 * Up to 1.15 the header and footer stay on one line; above it they may take two.
 */
import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { DocumentCard } from '..'
import { TEMAS, conTema, estilo } from '../__testing__/tema'
import { themeColors } from '@/libs/theme'

const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDims(),
}))

const conFuente = (fontScale: number, width = 390) => mockDims.mockReturnValue({ width, height: 844, scale: 2, fontScale })

const venta = {
  numero: 'A00418',
  vendedor: 'Emanuel Parraquini',
  direccion: 'Juan B. Justo 6376',
  nombre: 'Carlos',
  hora: '10:03',
  detalle: 'Entrega lun 7',
  importe: 214560,
  chip: { estado: 'confirmado' as const, label: 'Confirmado' },
}

describe.each(TEMAS)('DocumentCard con fuente del sistema (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  afterEach(() => conTema('light'))

  it.each([
    [1, 'fuente normal'],
    [1.15, 'tope sin ajuste'],
  ])('fontScale %s (%s): cabecera y pie en una línea', (escala) => {
    conFuente(escala)
    render(<DocumentCard {...venta} onPress={() => {}} />)
    expect(screen.getByText('A00418 · Emanuel Parraquini').props.numberOfLines).toBe(1)
    expect(screen.getByText('10:03 · Entrega lun 7').props.numberOfLines).toBe(1)
  })

  it.each([1.3, 2])('fontScale %s: cabecera y pie pasan a dos líneas', (escala) => {
    conFuente(escala)
    render(<DocumentCard {...venta} onPress={() => {}} />)
    expect(screen.getByText('A00418 · Emanuel Parraquini').props.numberOfLines).toBe(2)
    expect(screen.getByText('10:03 · Entrega lun 7').props.numberOfLines).toBe(2)
  })

  it.each([1, 1.3, 2])('fontScale %s: a full footer (balance and reason) wraps and is never cut', (escala) => {
    conFuente(escala)
    render(<DocumentCard {...venta} detalle={'Saldo $ 134.400,00 · Supera el tope de descuento'} pieCompleto onPress={() => {}} />)
    expect(screen.getByText(/134\.400,00/).props.numberOfLines).toBeUndefined()
    expect(screen.getByText('$ 214.560,00').props.numberOfLines).toBeUndefined()
  })

  it('plano con fuente grande: la fecha de entrega pasa a dos líneas', () => {
    conFuente(2)
    render(<DocumentCard {...venta} plano onPress={() => {}} />)
    expect(screen.getByText('Entrega lun 7').props.numberOfLines).toBe(2)
  })

  it('con fuente grande conserva el alto táctil, la superficie del tema y el estado en texto', () => {
    conFuente(2)
    render(<DocumentCard {...venta} onPress={() => {}} />)
    const tarjeta = screen.getByRole('button')
    expect(estilo(tarjeta).minHeight).toBeGreaterThanOrEqual(44)
    expect(estilo(tarjeta).backgroundColor).toBe(themeColors[tema].surface)
    expect(screen.getByText('Confirmado')).toBeTruthy()
  })
})
