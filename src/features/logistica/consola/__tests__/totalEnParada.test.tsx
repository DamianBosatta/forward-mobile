import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import type { ParadaDto } from '@/libs/api-client/types'
import { ParadaGrande } from '../ParadaGrande'
import { HojaDeRutaVista } from '../HojaDeRutaVista'
import { chipCobro } from '../cobroParada'

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))

/** Planilla 20-12, S10: la parada muestra el total del pedido (con IVA) junto al chip de cobro, cualquiera sea la forma de pago. */
const parada = (tipoCobro: string, montoCobrar?: number) =>
  ({ id: 'p1', orden: 1, ventaId: 'v1', clienteNombre: 'Abel', direccion: 'Calle 1 123', telefono: '1', cantidadBultos: 2, montoTotal: 12100, tipoCobro, montoCobrar, latitud: 0, longitud: 0, estado: 1 }) as unknown as ParadaDto
const grande = (p: ParadaDto) => ({ parada: p, numero: 1, total: 1, puedeLlamar: true, notaCargando: false, onLlamar: jest.fn(), onNota: jest.fn() })
const TOTAL = '$ 12.100,00'

describe.each(['light', 'dark'] as const)('Total del pedido en la parada (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it.each([['Contado', 12100], ['Saldo', 4000], ['Pagado', undefined], ['CuentaCorriente', undefined]] as const)(
    'ParadaGrande con %s muestra el total del pedido',
    (tipo, cobrar) => {
      const p = parada(tipo, cobrar)
      render(<ParadaGrande {...grande(p)} />)
      // The total (with VAT) sits with the payment chip whatever the payment form, as its own line.
      expect(screen.getByText(`Total ${TOTAL}`)).toBeTruthy()
      expect(chipCobro(p)).not.toBeNull()
    },
  )

  it('"A cobrar" solo aparece cuando se cobra en la calle', () => {
    const { rerender } = render(<ParadaGrande {...grande(parada('Saldo', 4000))} />)
    expect(screen.getByText('A cobrar')).toBeTruthy()
    // "A cobrar" keeps summing only what is collected (4000), not the order total.
    expect(screen.getByText('$ 4.000,00')).toBeTruthy()
    expect(screen.getByText(`Total ${TOTAL}`)).toBeTruthy()
    // Only two tiles (Piezas + A cobrar): the order total is not a third narrow tile.
    expect(screen.queryByText('Total del pedido')).toBeNull()
    rerender(<ParadaGrande {...grande(parada('Pagado'))} />)
    expect(screen.queryByText('A cobrar')).toBeNull()
  })

  it.each(['Contado', 'Pagado', 'CuentaCorriente'])('la lista "Después" muestra el total con %s', (tipo) => {
    const resumen = { total: 2, proxima: { parada: parada('Contado', 1), numero: 1 }, despues: [{ parada: { ...parada(tipo, tipo === 'Contado' ? 12100 : undefined), id: 'p2' }, numero: 2 }], reportadas: [], pospuestas: [] } as never
    render(<HojaDeRutaVista resumen={resumen} soloLectura={false} puedeReportar onLlegue={jest.fn()} onComoLlegar={jest.fn()} onLlamar={jest.fn()} puedeLlamar={() => true} onNota={jest.fn()} notaCargando={false} />)
    expect(screen.getAllByText(new RegExp(TOTAL.replace(/[$.]/g, '\\$&'))).length).toBeGreaterThanOrEqual(2)
  })
})
