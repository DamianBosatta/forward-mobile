import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, cajaDe, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { VentasSinSenalLista } from '../components/VentasSinSenalLista'
import type { EstadoEnCola, VentaEnCola } from '../lib/cola'

const venta = (clave: string, estado: EstadoEnCola, direccion: string): VentaEnCola => ({
  clave,
  alta: { clienteId: 'c1', depositoId: 'd1', tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false, descuentoGeneral: 0, items: [], claveIdempotencia: clave },
  encoladaEn: Date.UTC(2026, 9, 22, 14, 40),
  cliente: { direccion },
  visto: { total: 10, precios: {} },
  estado,
})

describe.each(TEMAS)('Offline sales list, neutral look (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('the dashed group and the sent cards are flat with the card radius', () => {
    render(
      <VentasSinSenalLista
        sinSenal={false}
        horaCatalogo={null}
        items={[
          venta('a', { tipo: 'esperando', fase: { paso: 'nueva' }, intentos: 0 }, 'Jara 1'),
          venta('c', { tipo: 'enviada', ventaId: 'v1', codigo: 'A1', estado: 'PendienteAutorizacion' }, 'Alem 3669'),
        ]}
      />,
    )
    const grupo = cajaDe(screen.getByText('Jara 1').parent as never)
    const tarjeta = cajaDe(screen.getByText('Alem 3669') as never)
    expect(grupo).toMatchObject({ borderRadius: radii.tarjetaPlana, borderStyle: 'dashed' })
    expect(tarjeta).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: c.surface })
    expect(tarjeta.shadowColor).toBeUndefined()
    expect(tarjeta.elevation).toBeUndefined()
    const avatar = screen.getByText(/^[A-Z0-9]{2}$/)
    expect(estilo(avatar).color).toBe(c.text)
    expect(cajaDe(avatar as never).backgroundColor).toBe(c.surfaceAlt)
  })
})
