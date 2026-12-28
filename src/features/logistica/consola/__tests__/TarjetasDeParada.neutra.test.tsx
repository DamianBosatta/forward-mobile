import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, cajaDe, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import { TarjetaGrupo } from '../GrupoParadaTarjeta'
import { TarjetaCobro } from '../ParadasCobro'
import { TarjetaProveedor } from '../TarjetaProveedor'
import type { ParadaProveedor } from '../paradaProveedor'
import { resumenRuta } from '../hojaDeRuta'

const p = (id: string, orden: number) =>
  ({ id, orden, ventaId: 'v' + id, clienteNombre: 'López', direccion: 'Av. Mitre 1234', telefono: '1', cantidadBultos: 1, montoTotal: 10, latitud: 0, longitud: 0, estado: EstadoParada.Pendiente }) as unknown as ParadaDto

/** La tarjeta plana: radio de tarjeta, sin borde ni sombra. */
function plana(e: Record<string, unknown> | undefined) {
  expect(e?.borderRadius).toBe(radii.tarjetaPlana)
  expect(e?.borderWidth ?? 0).toBe(0)
  expect(e?.elevation ?? 0).toBe(0)
  expect(e?.boxShadow).toBeUndefined()
}

describe.each(TEMAS)('las otras tarjetas de la consola, aspecto neutro (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('el grupo es plano y cada remito se distingue del botón «Entregar»', () => {
    const grupo = resumenRuta([p('a', 1), p('b', 2)]).grupos![0]
    render(<TarjetaGrupo grupo={grupo} onEntregar={jest.fn()} />)
    plana(estilo(screen.getByTestId(`grupo-${grupo.clave}`)))
    const remito = estilo(screen.getByTestId('remito-a'))
    expect(remito.backgroundColor).toBe(c.surface)
    expect(remito.borderColor).toBe(c.border)
    expect(estilo(screen.getByRole('button', { name: 'Entregar remito 1 de 2' })).backgroundColor).not.toBe(remito.backgroundColor)
  })

  it('el cobro es plano', () => {
    render(<TarjetaCobro parada={{ id: 'x', direccion: 'Av. Cobro 2', clienteNombre: 'Chela', estado: 0, montoACobrar: 10 } as unknown as ParadaCobro} numero={2} puedeCobrar onCobrar={jest.fn()} />)
    plana(cajaDe(screen.getByLabelText('Parada 2 de solo cobro: Av. Cobro 2')))
  })

  it('el proveedor es plano', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TarjetaProveedor hojaDeRutaId="h1" numero={2} puedeMarcar parada={{ id: 'q', proveedorNombre: 'Química Sur', direccion: 'Ruta 8', estado: 0 } as unknown as ParadaProveedor} />
      </QueryClientProvider>,
    )
    plana(cajaDe(screen.getByText('Ruta 8')))
  })
})
