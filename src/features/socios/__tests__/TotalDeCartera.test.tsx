import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { themeColors, typeScale } from '@/libs/theme'
import { TotalDeCartera } from '../components/TotalDeCartera'

describe.each(TEMAS)('TotalDeCartera (%s)', tema => {
  beforeEach(() => conTema(tema))

  it.each([
    ['cliente', 1254600, 'Me deben en total', '42 clientes'],
    ['proveedor', 622050, 'Les debo en total', '42 proveedores'],
    ['cliente', -500, 'Les debo en total', '42 clientes'],
    ['proveedor', -500, 'Me deben en total', '42 proveedores'],
  ] as const)('%s con total %p dice "%s"', (lado, saldoTotal, titulo, cantidad) => {
    render(<TotalDeCartera lado={lado} saldoTotal={saldoTotal} total={42} />)
    expect(screen.getByText(titulo)).toBeTruthy()
    expect(screen.getByText(cantidad)).toBeTruthy()
    expect(screen.queryByText(/-/)).toBeNull()
  })

  it('el importe va en cifra grande, positivo y en tinta', () => {
    render(<TotalDeCartera lado="cliente" saldoTotal={-1015230} total={2} />)
    expect(estilo(screen.getByText('$ 1.015.230,00'))).toMatchObject({ fontSize: typeScale.tituloGrande.fontSize, color: themeColors[tema].text })
  })

  it('en cero dice "Al día" sin importe', () => {
    render(<TotalDeCartera lado="cliente" saldoTotal={0} total={3} />)
    expect(screen.getByText('Al día')).toBeTruthy()
    expect(screen.queryByText(/\$/)).toBeNull()
  })

  it.each([null, undefined])('sin total del servidor (%p) no muestra ningún importe, solo la cantidad', saldoTotal => {
    render(<TotalDeCartera lado="proveedor" saldoTotal={saldoTotal} total={1} />)
    expect(screen.getByText('1 proveedor')).toBeTruthy()
    expect(screen.queryByText(/en total/)).toBeNull()
    expect(screen.queryByText(/\$/)).toBeNull()
  })

  it('con total vencido lo dice aparte, en tinta', () => {
    render(<TotalDeCartera lado="cliente" saldoTotal={500000} vencido={120000} total={3} />)
    expect(screen.getByText('Total vencido')).toBeTruthy()
    expect(estilo(screen.getByText('$ 120.000,00'))).toMatchObject({ color: themeColors[tema].text })
  })

  it('el vencido no depende de que venga el total', () => {
    render(<TotalDeCartera lado="cliente" vencido={0} total={3} />)
    expect(screen.getByText('Total vencido')).toBeTruthy()
    expect(screen.queryByText('Me deben en total')).toBeNull()
  })

  it('sin dato de vencido no dice nada', () => {
    render(<TotalDeCartera lado="cliente" saldoTotal={500000} total={3} />)
    expect(screen.queryByText('Total vencido')).toBeNull()
  })
})
