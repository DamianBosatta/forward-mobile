import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { marcaDePastilla, themeColors, useThemeStore } from '@/libs/theme'
import { BloqueDisponible } from '../components/TarjetaDeStock'
import { BotonFiltros, SelectorDeVista } from '../components/FiltrosDeStock'
import { RenglonDeStock } from '../components/RenglonDeStock'
import { TotalesDeStock } from '../components/TotalesDeStock'
import { SIN_FILTROS } from '../lib/stock-presentacion'

// Dirección C: sin lima; el teal de marca no marca estados; en pestañas y filtros "elegido" es la pastilla invertida (marcaDePastilla).

const RESUMEN = { totales: { filas: 2, articulos: 16, sinStock: 1, enAlerta: 4, conStock: 15, sinPeso: 0 }, depositos: [], lineas: [], marcas: [] }
const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>

describe.each(['light', 'dark'] as const)('Stock con dirección C (%s)', (tema) => {
  const c = themeColors[tema]
  const elegido = marcaDePastilla(c, true).caja
  beforeEach(() => useThemeStore.setState({ mode: tema }))

  it.each([
    [null, c.surfaceAlt, c.text],
    ['porAutorizar' as const, c.chip.porAutorizar.bg, c.chip.porAutorizar.text],
    ['anulado' as const, c.chip.anulado.bg, c.chip.anulado.text],
  ])('el bloque de disponible (%s) usa fondo suave y texto legible', (estado, fondo, texto) => {
    render(<BloqueDisponible cantidad="7" estado={estado ?? 'entregado'} numero={7} />)
    const cifra = screen.getByText('7', { includeHiddenElements: true })
    expect(flat(cifra).color).toBe(texto)
    expect(flat(screen.toJSON() as never).backgroundColor).toBe(fondo)
  })

  it('los totales son tarjetas neutras sin borde', () => {
    render(<TotalesDeStock resumen={RESUMEN as never} conError={false} vista="tarjetas" valorCosto={null} />)
    for (const nombre of ['Artículos: 16', 'En alerta: 4']) {
      expect(flat(screen.getByLabelText(nombre))).toMatchObject({ backgroundColor: c.surface })
      expect(flat(screen.getByLabelText(nombre)).borderWidth ?? 0).toBe(0)
    }
    expect(flat(screen.getByText('16')).color).toBe(c.text)
  })

  it('el contador elegido lleva la marca de "elegido"', () => {
    render(<TotalesDeStock resumen={RESUMEN as never} conError={false} vista="lista" valorCosto={null} contadores={{ filtros: SIN_FILTROS, onCambiar: jest.fn() }} />)
    expect(flat(screen.getByRole('button', { name: 'productos: 16' }))).toMatchObject(elegido)
    expect(flat(screen.getByRole('button', { name: 'sin stock: 1' }))).toMatchObject(marcaDePastilla(c, false).caja)
  })

  it('"hay stock" es un estado de éxito, no el teal de marca', () => {
    render(<RenglonDeStock item={{ id: 'a', producto: 'P', codigoPropio: 'P1', cantidadDisponible: 8, cantidadReservada: 0, stockMinimo: 2, enAlerta: false } as never} onPress={jest.fn()} />)
    expect(flat(screen.getByTestId('stock-punto-a')).backgroundColor).toBe(c.success)
  })

  it('la vista elegida y "Filtros (n activos)" llevan la marca de "elegido"', () => {
    render(<SelectorDeVista vista="tarjetas" onCambiar={jest.fn()} />)
    expect(flat(screen.getAllByRole('radio')[0])).toMatchObject(elegido)
    render(<BotonFiltros filtros={{ ...SIN_FILTROS, estados: ['SinStock'] }} onPress={jest.fn()} />)
    expect(flat(screen.getByRole('button'))).toMatchObject(elegido)
    expect(flat(screen.getByText(/Filtros/)).color).toBe(marcaDePastilla(c, true).texto)
  })
})
