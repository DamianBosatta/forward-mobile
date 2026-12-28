import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen, within } from '@testing-library/react-native'
import { marcaDeContorno, radii, themeColors } from '@/libs/theme'
import { BuscadorCartera } from '../components/BuscadorCartera'
import { OpcionesRadio } from '@/features/socios/components/OpcionesRadio'
import { HeroSaldo, SaldosPorCuenta } from '../components/SaldoDelCliente'
import { ClienteCard } from '../components/ClienteCard'
import { nombreDelDia } from '@/core/utils/horario'
import { HorarioEntregaEditor } from '../components/HorarioEntregaEditor'
import { clienteDeLista } from '../__testing__/ayuda'
import { cajaDe } from '@/core/ui/fw/__testing__/tema'

let mockModo: 'light' | 'dark' = 'light'
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockModo }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))

const plano = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>
const OPCIONES = [{ value: 'a', label: 'Contado' }, { value: 'b', label: 'Cuenta corriente' }]

describe.each(['light', 'dark'] as const)('Dirección C en clientes (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => { mockModo = modo })

  it('el hero de saldo es neutro: superficie sin borde y la cifra en color de texto', async () => {
    await render(<HeroSaldo saldo={1000} vencido={null} tope={2000} disponible={750} accessibilityLabel="Saldo" />)
    const hero = screen.getByTestId('hero-saldo')
    expect(plano(hero)).toMatchObject({ backgroundColor: c.surface })
    expect(plano(hero).borderWidth ?? 0).toBe(0)
    expect(plano(within(hero).getByText(/1\.000/, { includeHiddenElements: true })).color).toBe(c.text)
    expect(plano(screen.getByTestId('hero-credito-relleno')).backgroundColor).toBe(c.text)
  })

  it('el buscador de la cartera es una pastilla gris sin borde', async () => {
    await render(<BuscadorCartera valor="" onCambio={jest.fn()} />)
    expect(cajaDe(screen.getByLabelText('Buscar cliente'))).toMatchObject({ borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt })
    expect(cajaDe(screen.getByLabelText('Buscar cliente')).borderWidth ?? 0).toBe(0)
  })

  it('las dos cuentas van sin borde', async () => {
    await render(<SaldosPorCuenta tst={1} normal={2} />)
    expect(plano(screen.getByLabelText(/^Cuenta TST/))).toMatchObject({ backgroundColor: c.surface })
    expect(plano(screen.getByLabelText(/^Cuenta TST/)).borderWidth ?? 0).toBe(0)
  })

  it.each([
    ['en pastilla', { enPastilla: true }, c.surfaceAlt],
    ['en tarjeta', { enTarjeta: true }, 'transparent'],
    ['sueltas', {}, c.surface],
  ] as const)('las opciones %s marcan la elegida solo con contorno, sin cambiar el relleno', async (_nombre, props, sinElegir) => {
    await render(<OpcionesRadio titulo="Pago" opciones={OPCIONES} valor="a" onChange={jest.fn()} {...props} />)
    expect(plano(screen.getByRole('radio', { name: 'Contado' }))).toMatchObject(marcaDeContorno(c, true, sinElegir))
    expect(plano(screen.getByRole('radio', { name: 'Cuenta corriente' }))).toMatchObject(marcaDeContorno(c, false, sinElegir))
  })

  it('la fila de cliente abierta en el panel lleva la marca de elegido', async () => {
    await render(<ClienteCard cliente={clienteDeLista()} onPress={jest.fn()} variante="cartera" seleccionado />)
    expect(plano(screen.getAllByRole('button')[0])).toMatchObject(marcaDeContorno(c, true, c.surface))
  })

  it('el día elegido del horario lleva la marca de elegido', async () => {
    await render(<HorarioEntregaEditor filas={[{ dias: [1], desde: '08:00', hasta: '12:00' }]} onChange={jest.fn()} />)
    expect(plano(screen.getByRole('button', { name: nombreDelDia(1) }))).toMatchObject(marcaDeContorno(c, true, c.surface2))
    expect(plano(screen.getByRole('button', { name: nombreDelDia(2) }))).toMatchObject(marcaDeContorno(c, false, c.surface2))
  })
})
