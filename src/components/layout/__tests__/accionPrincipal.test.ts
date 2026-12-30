import { ArrowLeftRight, PackagePlus, ShoppingCart, UserPlus } from 'lucide-react-native'
import { accionPrincipal, type SeccionPrincipal } from '../accionPrincipal'

const conPermisos = (...pares: string[]) => (m: string, a: string) => pares.includes(`${m}:${a}`)
// `as never`: el resolver acepta el mismo `canDo` tipado de la app; el test lo arma con cadenas.
const resolver = (s: SeccionPrincipal, permisos: string[], puedeTransferir = false) =>
  accionPrincipal(s, conPermisos(...permisos) as never, puedeTransferir)

describe('accionPrincipal: el "+" de cada sección', () => {
  it.each([
    ['inicio', 'MOD_VENTAS:create', 'Nueva venta', '/(tabs)/ventas/nueva', ShoppingCart],
    ['ventas', 'MOD_VENTAS:create', 'Nueva venta', '/(tabs)/ventas/nueva', ShoppingCart],
    ['compras', 'MOD_COMPRAS:create', 'Nueva compra', '/(tabs)/compras/nueva', PackagePlus],
    ['clientes', 'MOD_CLIENTES:create', 'Nuevo cliente', '/(tabs)/socios/nuevo', UserPlus],
    ['proveedores', 'MOD_PROVEEDORES:create', 'Nuevo proveedor', '/(tabs)/proveedores/nuevo', UserPlus],
  ] as const)('%s con permiso abre %s', (seccion, permiso, label, ruta, icon) => {
    expect(resolver(seccion, [permiso])).toEqual({ label, ruta, icon })
  })

  it('Cobros abre Nueva transferencia solo si puede transferir', () => {
    expect(resolver('cobros', [], true)).toEqual({ label: 'Nueva transferencia', ruta: '/(tabs)/tesoreria/transferencia', icon: ArrowLeftRight })
    expect(resolver('cobros', [], false)).toBeNull()
  })

  it.each([
    ['inicio', 'MOD_VENTAS:create'],
    ['ventas', 'MOD_VENTAS:create'],
    ['compras', 'MOD_COMPRAS:create'],
    ['clientes', 'MOD_CLIENTES:create'],
    ['proveedores', 'MOD_PROVEEDORES:create'],
  ] as const)('%s sin %s: nada, aunque pueda crear lo de las otras secciones (no cae a Nueva venta)', (seccion, falta) => {
    const permisos = ['MOD_VENTAS:create', 'MOD_COMPRAS:create', 'MOD_CLIENTES:create', 'MOD_PROVEEDORES:create'].filter((p) => p !== falta)
    expect(resolver(seccion, permisos, true)).toBeNull()
  })

  it('leer no alcanza: solo crear habilita el "+"', () => {
    expect(resolver('compras', ['MOD_COMPRAS:read'])).toBeNull()
    expect(resolver('clientes', ['MOD_CLIENTES:read'])).toBeNull()
    expect(resolver('ventas', ['MOD_VENTAS:read'])).toBeNull()
  })
})
