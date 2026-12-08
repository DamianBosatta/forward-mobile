import { Alert } from 'react-native'
import { irASeccion, esRutaDeOperacion } from '../irASeccion'
import { registrarPantallaConTrabajo } from '../salidaConTrabajo'

describe('irASeccion', () => {
  const router = { push: jest.fn() }
  beforeEach(() => jest.clearAllMocks())

  it('sin nada a medias navega en el acto, como antes', () => {
    irASeccion(router, '/(tabs)/socios')
    expect(router.push).toHaveBeenCalledWith('/(tabs)/socios')
  })

  it('las operaciones con borrador se abren como pantalla singular (no se apila otra copia)', () => {
    irASeccion(router, '/(tabs)/ventas/nueva?clienteId=3')
    expect(router.push).toHaveBeenCalledWith('/(tabs)/ventas/nueva?clienteId=3', { dangerouslySingular: true })
    expect(['/(tabs)/compras/nueva', '/(tabs)/cuentas/cobro', '/(tabs)/tesoreria/pagos/pagar', '/(tabs)/tesoreria/transferencia'].every(esRutaDeOperacion)).toBe(true)
    expect(esRutaDeOperacion('/(tabs)/ventas')).toBe(false)
  })

  it('con una operación a medias espera la respuesta: Seguir editando no navega', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    const salir = registrarPantallaConTrabajo({ ruta: '/(tabs)/ventas/nueva', pedirSalida: () => new Promise((r) => { Alert.alert('t', 'm', [{ text: 'x', onPress: () => r(false) }]) }) })
    const ir = irASeccion(router, '/(tabs)/socios')
    alerta.mock.calls[0][2]![0].onPress!()
    await ir
    expect(router.push).not.toHaveBeenCalled()
    salir()
  })
})
