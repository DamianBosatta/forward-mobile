// Neutral look: flat cards in the product sheet, and the minimum-sale row outlined in the text colour.
import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { FichaProducto } from '../components/FichaProducto'

jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: jest.fn(), post: jest.fn() } }))

const { api } = jest.requireMock('@/core/api/client') as { api: { get: jest.Mock; post: jest.Mock } }
const producto = { productoId: 'p1', nombre: 'Saphirus Aerosol', codigoPropio: 'SAP-AER-250', precioVenta: 100, esPadreDeVariantes: false, ventaMinimaUnidades: 12, disponible: true, disponibleVentaMinima: true, variantes: [], imageUrl: null }

beforeEach(() => {
  api.get.mockImplementation((url: string) => Promise.resolve(url.startsWith('/api/v1/catalogo/p1?') ? producto : []))
  api.post.mockResolvedValue([])
})

describe.each(['light', 'dark'] as const)('FichaProducto, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))
  const pintar = async () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><FichaProducto productoId="p1" /></QueryClientProvider>)
    await screen.findByText('Cómo se vende')
  }
  const fila = (nodo: any) => {
    let actual = nodo.parent
    while (actual && estilo(actual).minHeight === undefined) actual = actual.parent
    return { nodo: actual, estilo: estilo(actual) }
  }

  it('the minimum-sale row: outline of 2 in the text colour, radius 12, no teal', async () => {
    await pintar()
    const nombre = screen.getByText('Bulto · venta mínima')
    expect(fila(nombre).estilo).toMatchObject({ borderWidth: 2, borderColor: c.text, backgroundColor: 'transparent', borderRadius: radii.contorno, paddingHorizontal: 10, paddingVertical: 6 })
    expect(estilo(nombre).color).toBe(c.text)
    expect(estilo(screen.getByText('12 u.')).color).toBe(c.text)
  })

  it('the price card is flat: radius 12, no border, no shadow', async () => {
    await pintar()
    const tarjeta = estilo(screen.getByTestId('ficha-precio-tarjeta'))
    expect(tarjeta).toMatchObject({ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana })
    expect(tarjeta.borderWidth).toBeUndefined()
    expect(tarjeta.elevation).toBeUndefined()
    expect(tarjeta.shadowOpacity).toBeUndefined()
    expect(tarjeta.boxShadow).toBeUndefined()
  })

  it('the list of sale formats has no box of its own', async () => {
    await pintar()
    let lista = fila(screen.getByText('Unidad')).nodo!
    while (estilo(lista).minHeight !== undefined || lista.props.style === undefined) lista = lista.parent!
    expect(estilo(lista).borderWidth).toBeUndefined()
  })

  it('the fragrance section card uses the flat card radius', async () => {
    api.get.mockImplementation((url: string) => Promise.resolve(url.startsWith('/api/v1/catalogo/p1?') ? { ...producto, esPadreDeVariantes: true, variantes: [{ productoId: 'v1', nombre: 'Lavanda', disponible: true }] } : []))
    await pintar()
    let seccion = (await screen.findByText('Fragancias (1)')).parent!
    while (estilo(seccion).backgroundColor === undefined) seccion = seccion.parent!
    expect(estilo(seccion).borderRadius).toBe(radii.tarjetaPlana)
  })
})
