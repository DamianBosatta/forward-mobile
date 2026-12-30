import React from 'react'
import { ActivityIndicator, Linking, StyleSheet } from 'react-native'
import { screen, userEvent, within } from '@testing-library/react-native'
import ClientesScreen from '../../../../app/(tabs)/socios/index'
import { ClienteCard } from '../components/ClienteCard'
import { api } from '@/core/api/client'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '../__testing__/ayuda'
import { radii, themeColors, typeScale } from '@/libs/theme'

const mockPush = jest.fn()
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ dispatch: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({ DrawerActions: { openDrawer: jest.fn() } }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isLarge: false }) }))

/** Propuesta "Clientes como venta", frames 1 a 4: la lista de clientes con la visual de "Elegir cliente" de la venta. */
const get = api.get as jest.Mock
const estilo = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true, canCreate: true }])
  get.mockResolvedValue(pagina([clienteDeLista()], 142))
})

it('la fila no lleva iniciales: abre con la dirección (lámina de lista)', async () => {
  renderConQuery(<ClientesScreen />)

  const fila = await screen.findByRole('button', { name: /Av\. del Valle 89/ })
  expect(within(fila).queryByText('DV')).toBeNull()
  expect(within(fila).getByText('Av. del Valle 89')).toBeTruthy()
})

it('las filas van planas, en el orden del servidor', async () => {
  get.mockResolvedValue(pagina([clienteDeLista({ id: 'a', direccion: 'Av. del Valle 89' }), clienteDeLista({ id: 'b', direccion: 'Alsina 20' })], 2))
  renderConQuery(<ClientesScreen />)

  // El orden lo da el servidor (OrdenarPor=Direccion): la lista no reordena.
  await screen.findByText('Alsina 20')
  const filas = screen.getAllByRole('button', { name: /^(Av\. del Valle 89|Alsina 20)/ })
  expect(filas[0].props.accessibilityLabel).toMatch(/^Av\. del Valle 89/)
  for (const fila of filas) expect(estilo(fila).borderRadius).toBeUndefined()
})

it('cartera de otro vendedor: dice "Cliente de otro vendedor" con texto, sin saldo', async () => {
  get.mockResolvedValue(pagina([clienteDeLista({ esPropio: false, puedeVerSaldo: false, saldoAmount: 0, vendedorResponsableNombre: 'Lucía R.' })], 1))
  renderConQuery(<ClientesScreen />)

  const fila = await screen.findByRole('button', { name: /Av\. del Valle 89/ })
  expect(within(fila).getByText('Cliente de otro vendedor')).toBeTruthy()
  expect(within(fila).getByText('Vende: Lucía R.')).toBeTruthy()
  expect(within(fila).queryByText(/\$/)).toBeNull()
})

it('WhatsApp es un botón redondo de 44, que no abre la ficha', async () => {
  renderConQuery(<ClientesScreen />)

  await screen.findByText('Av. del Valle 89')
  const whatsapp = screen.getByRole('button', { name: 'WhatsApp a Chela · Kiosco Chela' })
  expect(estilo(whatsapp)).toMatchObject({ width: 44, height: 44 })
  await userEvent.press(whatsapp)
  expect(Linking.openURL).toHaveBeenCalledWith(expect.stringContaining('wa.me/'))
  expect(mockPush).not.toHaveBeenCalled()
})

it('la cantidad y "Me deben en total" van en una tarjeta, con el saldo en cifra mediana', async () => {
  get.mockResolvedValue({ ...pagina([clienteDeLista()], 142), saldoTotal: 1015230 })
  renderConQuery(<ClientesScreen />)

  const resumen = await screen.findByTestId('pie-clientes')
  expect(within(resumen).getByText('142 clientes')).toBeTruthy()
  expect(within(resumen).getByText('Me deben en total')).toBeTruthy()
  expect(estilo(within(resumen).getByText('$ 1.015.230,00'))).toMatchObject({
      fontSize: typeScale.tituloGrande.fontSize,
      lineHeight: typeScale.tituloGrande.lineHeight,
      // El teal de marca no marca cifras: el saldo total va en tinta.
      color: themeColors.light.text,
    })
})

it('el buscador es el grande de la venta (52 de alto)', async () => {
  renderConQuery(<ClientesScreen />)
  await screen.findByText('Av. del Valle 89')

  expect(estilo(screen.getByTestId('buscador-cartera'))).toMatchObject({ height: 52 })
})

it('mientras carga se ven esqueletos de fila, no la ruedita', async () => {
  get.mockImplementation(() => new Promise(() => {}))
  renderConQuery(<ClientesScreen />)

  expect((await screen.findAllByTestId('esqueleto-fila')).length).toBeGreaterThan(0)
  expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0)
})

it('sin variante, ClienteCard sigue siendo la fila plana de siempre (lista "Me deben" y cobros)', () => {
  renderConQuery(<ClienteCard cliente={clienteDeLista()} onPress={jest.fn()} />)

  expect(screen.queryByText('DV')).toBeNull()
  expect(estilo(screen.getByRole('button', { name: /Av\. del Valle 89/ })).borderRadius).toBeUndefined()
})
