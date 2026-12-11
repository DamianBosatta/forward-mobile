import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useThemeStore } from '@/libs/theme'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import { PARADA_COBRO_COBRADA, PARADA_COBRO_PENDIENTE } from '@/features/cobros/paradaCobro'
import { TarjetaCobro } from '../ParadasCobro'
import { ParadaCobroPantalla } from '../ParadaCobroPantalla'

jest.mock('@/libs/api-client/logistica', () => ({ useMediosCobroChofer: () => ({ data: [], isError: false }) }))
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }), usePathname: () => '/' }))

const AVISO = 'Ya pagó $ 8.000,00 al chofer, falta rendir'
const parada = (extra: Partial<ParadaCobro> = {}) =>
  ({ id: 'p1', orden: 1, estado: PARADA_COBRO_PENDIENTE, clienteNombre: 'Graciela Ruiz', direccion: 'Av. del Valle 89', deudaCliente: 20000, ...extra }) as ParadaCobro

describe.each(['light', 'dark'] as const)('paradas de solo cobro: lo pagado al chofer sin rendir (tema %s)', (modo) => {
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('la tarjeta de la parada pendiente avisa y deja "Debe" como manda la API', () => {
    render(<TarjetaCobro parada={parada({ pagadoAlChoferSinRendir: 8000 })} numero={4} puedeCobrar onCobrar={() => {}} />)
    expect(screen.getByText(AVISO)).toBeTruthy()
    expect(screen.getByText('Debe $ 20.000,00')).toBeTruthy()
  })

  it.each([[null], [undefined], [0]])('la tarjeta con %p queda como siempre', (monto) => {
    render(<TarjetaCobro parada={parada({ pagadoAlChoferSinRendir: monto })} numero={4} puedeCobrar onCobrar={() => {}} />)
    expect(screen.queryByText(/al chofer/)).toBeNull()
  })

  it('una parada ya cobrada no repite el aviso', () => {
    render(<TarjetaCobro parada={parada({ estado: PARADA_COBRO_COBRADA, montoCobrado: 5000, pagadoAlChoferSinRendir: 8000 })} numero={4} puedeCobrar={false} onCobrar={() => {}} />)
    expect(screen.queryByText(/al chofer/)).toBeNull()
  })

  const pantalla = (p: ParadaCobro) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ParadaCobroPantalla parada={p} numero={4} total={4} enviando={false} error={null} resultado={null} onCerrar={() => {}} onCobrar={() => {}} onNoCobre={() => {}} />
      </QueryClientProvider>,
    )

  it('la pantalla de cobrar avisa debajo del saldo del cliente, sin restárselo', () => {
    pantalla(parada({ pagadoAlChoferSinRendir: 8000 }))
    expect(screen.getByText(AVISO)).toBeTruthy()
    expect(screen.getByText('$ 20.000,00')).toBeTruthy()
  })

  it('la pantalla de cobrar sin dato no dice nada', () => {
    pantalla(parada())
    expect(screen.queryByText(/al chofer/)).toBeNull()
  })
})
