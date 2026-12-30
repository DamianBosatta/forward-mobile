import { Linking } from 'react-native'
import { opcionesDeMenu, type DatosDelMenu } from '../lib/menuDeCartera'

const nada = () => {}
const todo = (extra: Partial<DatosDelMenu> = {}): DatosDelMenu => ({
  lado: 'cliente', telefono: '223 555-0142', direccion: 'Alem 3669', saldo: 'Me debe $ 10,00',
  onVerCuenta: nada, onEditar: nada, onOperar: nada, onCobrar: nada, ...extra,
})
const rotulos = (datos: DatosDelMenu) => opcionesDeMenu(datos).map(o => o.label)

beforeEach(() => { jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined) })

it('con todo permitido, las seis opciones en orden', () => {
  expect(rotulos(todo())).toEqual(['Llamar', 'Cómo llegar', 'Ver la cuenta', 'Editar', 'Nueva venta', 'Cobrar'])
  expect(rotulos(todo({ lado: 'proveedor' }))).toEqual(['Llamar', 'Cómo llegar', 'Ver la cuenta', 'Editar', 'Nueva compra', 'Pagar'])
})

it.each([
  ['telefono', 'Llamar'],
  ['direccion', 'Cómo llegar'],
  ['onVerCuenta', 'Ver la cuenta'],
  ['onEditar', 'Editar'],
  ['onOperar', 'Nueva venta'],
  ['onCobrar', 'Cobrar'],
] as const)('sin %s no se ofrece "%s"', (dato, rotulo) => {
  expect(rotulos(todo({ [dato]: null }))).not.toContain(rotulo)
})

it('Llamar y Cómo llegar muestran el teléfono y abren el teléfono y el mapa', () => {
  const [llamar, llegar] = opcionesDeMenu(todo())
  expect(llamar.detalle).toBe('223 555-0142')
  llamar.onPress()
  llegar.onPress()
  expect(Linking.openURL).toHaveBeenNthCalledWith(1, 'tel:2235550142')
  expect(Linking.openURL).toHaveBeenNthCalledWith(2, 'https://www.google.com/maps/search/?api=1&query=Alem%203669')
})

it('"Ver la cuenta" lleva el saldo como detalle, y sin saldo visible va sin él', () => {
  const cuenta = (datos: DatosDelMenu) => opcionesDeMenu(datos).find(o => o.label === 'Ver la cuenta')
  expect(cuenta(todo())?.detalle).toBe('Me debe $ 10,00')
  expect(cuenta(todo({ saldo: null }))?.detalle).toBeUndefined()
})
