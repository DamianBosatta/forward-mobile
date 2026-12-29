/**
 * Bloque 9A — el menú lateral.
 *
 * PR 0.4: solo ofrece los módulos del alcance aprobado, ni siquiera a un administrador.
 * PR 0.3: los nombres siguen la lámina Menu ("Ventas", "Catálogo" y "Stock",
 * "Cuentas corrientes"...) y cada usuario ve solo lo que sus permisos le dejan usar.
 */
import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import CustomDrawerContent from '../CustomDrawerContent'
import { permisosDesde } from '@/core/auth/lib/permisos'

const mockPush = jest.fn()
const mockCanDo = jest.fn()
let mockRoles: string[] = []
let mockPermisos: { module: string; canRead: boolean }[] = []

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('expo-router/drawer', () => ({ useDrawerStatus: () => 'closed' }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
}))
jest.mock('@/core/utils/haptics', () => ({
  safeHaptics: { impact: jest.fn(), notification: jest.fn() },
}))
const mockCerrarSesion = jest.fn()
jest.mock('@/features/cuenta/hooks/useCerrarSesion', () => ({ useCerrarSesion: () => ({ cerrarSesion: mockCerrarSesion }) }))
jest.mock('@/core/auth/RequirePermission', () => ({
  usePermissions: () => ({ canDo: mockCanDo }),
}))
jest.mock('@/core/auth/hooks/useAuth', () => ({
  useAuth: () => ({ refreshPermissions: jest.fn(), logout: jest.fn() }),
}))
jest.mock('@/core/auth/store/auth.store', () => ({
  useAuthStore: (seleccion?: (s: unknown) => unknown) => {
    const estado = { isAuthenticated: true, user: { nombre: 'Emanuel', apellido: 'Parraquini', roles: mockRoles, permissions: mockPermisos, depositoNombre: 'Depósito Haedo' } }
    return seleccion ? seleccion(estado) : estado
  },
}))

const props = (ruta = 'index') => ({ state: { routeNames: [ruta], index: 0 } }) as any

/** canDo que solo concede los pares módulo:acción listados. */
const conPermisos = (...pares: string[]) => mockCanDo.mockImplementation((m: string, a: string) => pares.includes(`${m}:${a}`))

const comoAdmin = () => {
  mockCanDo.mockImplementation(() => true)
  mockRoles = ['Administrador', 'AdministradorSistemas', 'Gerencia', 'Empleado']
  // El servidor le agrega el catálogo completo de capacidades al super-admin (capabilities.ts).
  mockPermisos = [{ module: 'CAP_OPERAR_DEPOSITO', canRead: true }, { module: 'CAP_ARMAR_VIAJES', canRead: true }]
}

const SECCIONES = ['VENDER', 'COMPRAR', 'GESTIÓN']

const FUERA_DE_ALCANCE = ['Usuarios', 'Depósitos', 'Cargas masivas', 'Viajes', 'Vehículos', 'Perfiles', 'Roles']

// Sin pantalla todavía: no se ofrecen enlaces a pantallas que no existen.
const SIN_PANTALLA: string[] = []

/** Las filas de Logística viven plegadas: se abren tocando "Logística". */
const HIJOS_DE_LOGISTICA = ['Picking', 'Consola del chofer']
const abrirLogistica = async () => userEvent.press(screen.getByRole('button', { name: 'Logística' }))

const APROBADOS = [
  'Inicio',
  'Ventas',
  'Compras',
  'Proveedores',
  'Clientes',
  'Catálogo',
  'Stock',
  'Cuentas corrientes',
  'Tesorería',
  'Calendario',
  'Reportes',
  'Logística',
  'Mi cuenta y contraseña',
]

const RUTAS_FUERA_DE_ALCANCE = ['/usuarios', '/inventario/depositos', '/inventario/nuevo', '/logistica/viajes', '/logistica/vehiculos']

describe('CustomDrawerContent — recorte al alcance aprobado', () => {
  beforeEach(() => {
    mockPush.mockClear()
    comoAdmin()
  })

  it('el encabezado muestra el depósito del usuario junto a su rol', () => {
    comoAdmin()
    mockRoles = ['Empleado']
    render(<CustomDrawerContent {...props()} />)
    expect(screen.getByText(/Depósito Haedo/)).toBeTruthy()
  })

  it('no ofrece ningún módulo fuera de alcance ni sin pantalla, ni siquiera a un administrador', () => {
    render(<CustomDrawerContent {...props()} />)

    for (const nombre of [...FUERA_DE_ALCANCE, ...SIN_PANTALLA]) {
      expect(screen.queryByText(new RegExp(nombre, 'i'))).toBeNull()
    }
  })

  it('ofrece los módulos aprobados, en las secciones del diseño', () => {
    render(<CustomDrawerContent {...props()} />)

    for (const nombre of [...APROBADOS, ...SECCIONES]) {
      expect(screen.getByText(nombre)).toBeTruthy()
    }
    // Cambios de L4: "Transferencias", "Avisos" y "Preparación de pedidos" ya no son entradas del menú.
    for (const viejo of ['Transferencias', 'Avisos', 'Preparación de pedidos', 'LOGÍSTICA']) {
      expect(screen.queryByText(viejo)).toBeNull()
    }
  })

  it('Logística es una sola fila plegada; al tocarla despliega Picking y la Consola del chofer, y otra vez la pliega', async () => {
    render(<CustomDrawerContent {...props()} />)
    const fila = screen.getByRole('button', { name: 'Logística' })
    expect(fila.props.accessibilityState).toMatchObject({ expanded: false })
    for (const h of HIJOS_DE_LOGISTICA) expect(screen.queryByText(h)).toBeNull()

    await userEvent.press(fila)
    expect(screen.getByRole('button', { name: 'Logística' }).props.accessibilityState).toMatchObject({ expanded: true })
    for (const h of HIJOS_DE_LOGISTICA) expect(screen.getByText(h)).toBeTruthy()
    expect(mockPush).not.toHaveBeenCalled()

    await userEvent.press(screen.getByRole('button', { name: 'Logística' }))
    for (const h of HIJOS_DE_LOGISTICA) expect(screen.queryByText(h)).toBeNull()
  })

  it('Picking lleva a la pantalla de la ex Preparación y Tesorería a la de siempre', async () => {
    render(<CustomDrawerContent {...props()} />)
    await abrirLogistica()
    await userEvent.press(screen.getByRole('button', { name: 'Picking' }))
    await userEvent.press(screen.getByRole('button', { name: 'Consola del chofer' }))
    await userEvent.press(screen.getByRole('button', { name: 'Tesorería' }))
    expect(mockPush.mock.calls.map(([r]) => r)).toEqual(['/(tabs)/logistica/picking', '/(tabs)/logistica/consola', '/(tabs)/tesoreria'])
  })

  it('las secciones salen en el orden del diseño y cada entrada cae en la suya', () => {
    render(<CustomDrawerContent {...props()} />)

    const titulos = screen.getAllByRole('header').map((h) => h.props.children)
    expect(titulos).toEqual(SECCIONES)
    const texto = JSON.stringify(screen.toJSON())
    const posicion = (t: string) => texto.indexOf(JSON.stringify(t))
    const orden = ['Inicio', 'VENDER', 'Ventas', 'Clientes', 'Catálogo', 'COMPRAR', 'Compras', 'Proveedores', 'GESTIÓN', 'Stock', 'Cuentas corrientes', 'Tesorería', 'Calendario', 'Logística', 'Reportes']
    const posiciones = orden.map(posicion)
    expect(orden.filter((t, i) => posiciones[i] < 0)).toEqual([])
    expect([...posiciones].sort((a, b) => a - b)).toEqual(posiciones)
  })

  it('"Cerrar sesión" va al pie, pide confirmar y recién ahí cierra la sesión con la función de siempre', async () => {
    mockCerrarSesion.mockClear()
    render(<CustomDrawerContent {...props()} />)

    await userEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(screen.getByText('Se cierra aquí y en los demás dispositivos; en la web puede seguir abierta unos minutos.')).toBeTruthy()
    expect(mockCerrarSesion).not.toHaveBeenCalled()

    await userEvent.press(screen.getByTestId('confirmar-cerrar-sesion'))
    expect(mockCerrarSesion).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('confirmar-cerrar-sesion')).toBeNull()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('Cancelar en la confirmación deja la sesión abierta', async () => {
    mockCerrarSesion.mockClear()
    render(<CustomDrawerContent {...props()} />)

    await userEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }))
    await userEvent.press(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByTestId('confirmar-cerrar-sesion')).toBeNull()
    expect(mockCerrarSesion).not.toHaveBeenCalled()
  })

  it('ninguna entrada del menú navega a una ruta fuera de alcance', async () => {
    const user = userEvent.setup()
    render(<CustomDrawerContent {...props()} />)

    for (const nombre of APROBADOS) {
      await user.press(screen.getByRole('button', { name: nombre }))
      // Logística solo despliega: sus hijas se tocan aparte.
      if (nombre === 'Logística') for (const h of HIJOS_DE_LOGISTICA) await user.press(screen.getByRole('button', { name: h }))
    }

    const rutas = mockPush.mock.calls.map(([ruta]) => String(ruta))
    expect(rutas).toHaveLength(APROBADOS.length - 1 + HIJOS_DE_LOGISTICA.length)
    for (const fuera of RUTAS_FUERA_DE_ALCANCE) {
      expect(rutas.some((r) => r.includes(fuera))).toBe(false)
    }
  })

  it('marca la entrada de la pantalla actual, también en sus pantallas hijas', () => {
    render(<CustomDrawerContent {...props('ventas/nueva')} />)

    expect(screen.getByRole('button', { name: 'Ventas' }).props.accessibilityState).toMatchObject({ selected: true })
    expect(screen.getByRole('button', { name: 'Inicio' }).props.accessibilityState).toMatchObject({ selected: false })
  })

  // Sections are Stacks inside the Drawer (A-05): the drawer route is the section and the screen is nested.
  const conSeccion = (seccion: string, pantalla?: string, comoParametro = false) =>
    ({
      state: {
        routeNames: ['index', seccion],
        index: 1,
        routes: [
          { name: 'index' },
          {
            name: seccion,
            ...(pantalla && !comoParametro ? { state: { index: 1, routes: [{ name: 'index' }, { name: pantalla }] } } : {}),
            ...(pantalla && comoParametro ? { params: { screen: pantalla } } : {}),
          },
        ],
      },
    }) as any
  const seleccionada = (nombre: string) => screen.getByRole('button', { name: nombre }).props.accessibilityState.selected

  it.each([
    ['ventas', 'nueva', 'Ventas'],
    ['ventas', '[id]', 'Ventas'],
    ['inventario', 'stock', 'Stock'],
    ['logistica', 'consola', 'Consola del chofer'],
    ['logistica', 'picking', 'Picking'],
    ['perfil', 'clave', 'Mi cuenta y contraseña'],
    ['perfil', 'usuarios', 'Mi cuenta y contraseña'],
    ['perfil', 'index', 'Mi cuenta y contraseña'],
  ])('en %s/%s del Stack de la sección marca %s', (seccion, pantalla, entrada) => {
    render(<CustomDrawerContent {...conSeccion(seccion, pantalla)} />)
    // Estando en una hija de Logística, el grupo abre solo y la hija queda marcada.

    expect(seleccionada(entrada)).toBe(true)
    expect(seleccionada('Inicio')).toBe(false)
  })

  it('en la pantalla de Stock no resalta Catálogo, y en el índice de inventario sí', () => {
    const { unmount } = render(<CustomDrawerContent {...conSeccion('inventario', 'stock')} />)
    expect(seleccionada('Catálogo')).toBe(false)
    unmount()
    render(<CustomDrawerContent {...conSeccion('inventario', 'index')} />)
    expect(seleccionada('Catálogo')).toBe(true)
    expect(seleccionada('Stock')).toBe(false)
  })

  it('antes de que el Stack de la sección tenga estado usa la pantalla pedida en los parámetros', () => {
    render(<CustomDrawerContent {...conSeccion('inventario', 'stock', true)} />)

    expect(seleccionada('Stock')).toBe(true)
    expect(seleccionada('Catálogo')).toBe(false)
  })
})

describe('CustomDrawerContent — filtrado por permisos (usuario sin rol de administrador)', () => {
  beforeEach(() => {
    mockRoles = ['Empleado']
    mockPermisos = []
  })

  const visibles = () => APROBADOS.filter((n) => screen.queryByText(n) !== null)

  it('un vendedor ve ventas, clientes, catálogo y su cuenta corriente; no compras, cobros ni logística', () => {
    conPermisos('MOD_VENTAS:read', 'MOD_VENTAS:create', 'MOD_CLIENTES:read', 'MOD_CATALOGO:read', 'MOD_STOCK:read', 'MOD_CC:read')
    render(<CustomDrawerContent {...props()} />)

    expect(visibles()).toEqual(['Inicio', 'Ventas', 'Clientes', 'Catálogo', 'Stock', 'Cuentas corrientes', 'Calendario', 'Reportes', 'Mi cuenta y contraseña'])
    expect(screen.getByText('VENDER')).toBeTruthy()
    expect(screen.getByText('GESTIÓN')).toBeTruthy()
    // Un grupo sin entradas visibles no deja su título colgado.
    expect(screen.queryByText('COMPRAR')).toBeNull()
    expect(screen.queryByText('Logística')).toBeNull()
  })

  it('un usuario que solo consulta stock lo ve en GESTIÓN y no bajo VENDER (F718)', () => {
    conPermisos('MOD_STOCK:read')
    render(<CustomDrawerContent {...props()} />)

    expect(screen.getByText('Stock')).toBeTruthy()
    expect(screen.queryByText('VENDER')).toBeNull()
    expect(screen.getByText('GESTIÓN')).toBeTruthy()
  })

  it('Proveedores sale con MOD_PROVEEDORES:read, junto a Compras, y no depende de Clientes ni de Compras', async () => {
    conPermisos('MOD_PROVEEDORES:read')
    render(<CustomDrawerContent {...props()} />)

    expect(visibles()).toEqual(['Inicio', 'Proveedores', 'Calendario', 'Mi cuenta y contraseña'])
    await userEvent.press(screen.getByRole('button', { name: 'Proveedores' }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/proveedores')
  })

  it('con Clientes y Compras pero sin MOD_PROVEEDORES no aparece Proveedores', () => {
    conPermisos('MOD_CLIENTES:read', 'MOD_COMPRAS:read')
    render(<CustomDrawerContent {...props()} />)

    expect(visibles()).toEqual(['Inicio', 'Compras', 'Clientes', 'Calendario', 'Mi cuenta y contraseña'])
  })

  // S8 (T1): la web muestra "Ventas / Presupuestos" con MOD_VENTAS:create (sidebar.tsx); leer no alcanza.
  // Reportes no cambia: sigue pidiendo leer ventas.
  it('con Ventas solo en lectura no aparece la entrada Ventas, como en la web', () => {
    conPermisos('MOD_VENTAS:read')
    render(<CustomDrawerContent {...props()} />)

    expect(visibles()).toEqual(['Inicio', 'Calendario', 'Reportes', 'Mi cuenta y contraseña'])
  })

  it('con solo lectura de pedidos tampoco aparece Ventas', () => {
    conPermisos('MOD_PEDIDOS:read')
    render(<CustomDrawerContent {...props()} />)

    expect(screen.queryByText('Ventas')).toBeNull()
  })

  it('un chofer (lee ventas pero no las crea) ve su consola y no el módulo de ventas', () => {
    conPermisos('MOD_VENTAS:read', 'MOD_VIAJES:read')
    render(<CustomDrawerContent {...props()} />)

    expect(visibles()).toEqual(['Inicio', 'Calendario', 'Logística', 'Mi cuenta y contraseña'])
    expect(screen.queryByText('VENDER')).toBeNull()
  })

  it('sin ningún permiso quedan Inicio, Calendario (el servidor no los gatea por módulo) y Mi cuenta', () => {
    conPermisos()
    render(<CustomDrawerContent {...props()} />)

    expect(visibles()).toEqual(['Inicio', 'Calendario', 'Mi cuenta y contraseña'])
    expect(screen.queryByText('VENDER')).toBeNull()
    expect(screen.queryByText('COMPRAR')).toBeNull()
    expect(screen.queryByText('Logística')).toBeNull()
  })

  it('Tesorería pide MOD_PAGOS como antes la pedía Transferencias', () => {
    conPermisos('MOD_CLIENTES:read')
    const { unmount } = render(<CustomDrawerContent {...props()} />)
    expect(screen.queryByText('Tesorería')).toBeNull()
    unmount()

    conPermisos('MOD_PAGOS:read')
    render(<CustomDrawerContent {...props()} />)
    expect(screen.getByText('Tesorería')).toBeTruthy()
  })

  it('Logística desaparece entera sin MOD_VIAJES', () => {
    mockPermisos = []
    conPermisos('MOD_CLIENTES:read')
    render(<CustomDrawerContent {...props()} />)
    expect(screen.queryByText('Logística')).toBeNull()
  })

  it('el chofer (solo MOD_VIAJES) ve la Consola del chofer pero no Picking', async () => {
    mockPermisos = []
    conPermisos('MOD_VIAJES:read')
    render(<CustomDrawerContent {...props()} />)
    await abrirLogistica()
    expect(screen.getByText('Consola del chofer')).toBeTruthy()
    expect(screen.queryByText('Picking')).toBeNull()
  })

  it('quien opera el depósito (CAP_OPERAR_DEPOSITO) ve Picking', async () => {
    mockPermisos = [{ module: 'CAP_OPERAR_DEPOSITO', canRead: true }]
    conPermisos('MOD_VIAJES:read')
    render(<CustomDrawerContent {...props()} />)
    await abrirLogistica()
    expect(screen.getByText('Picking')).toBeTruthy()
    expect(screen.getByText('Consola del chofer')).toBeTruthy()
  })

  it('quien arma viajes (CAP_ARMAR_VIAJES) ve Picking', async () => {
    mockPermisos = [{ module: 'CAP_ARMAR_VIAJES', canRead: true }]
    conPermisos('MOD_VIAJES:read')
    render(<CustomDrawerContent {...props()} />)
    await abrirLogistica()
    expect(screen.getByText('Picking')).toBeTruthy()
  })

  it('Autorizaciones aparece solo con la capacidad de autorizar ventas, aunque lea ventas', async () => {
    conPermisos('MOD_VENTAS:read', 'MOD_VENTAS:create')
    const { unmount } = render(<CustomDrawerContent {...props()} />)
    expect(screen.queryByText('Autorizaciones')).toBeNull()
    unmount()

    mockPermisos = [{ module: 'CAP_AUTORIZAR_VENTA', canRead: true }]
    render(<CustomDrawerContent {...props()} />)
    await userEvent.press(screen.getByRole('button', { name: 'Autorizaciones' }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/autorizaciones')
  })
})

/**
 * C-004, lote L-12: el menú sale de las filas que manda el backend para cada puesto sembrado
 * (PuestoSeeder) y de las capacidades que implica su clave (AppCapabilities.CapacidadesQueImplicaElPuesto),
 * nunca del rol del usuario.
 */
describe('CustomDrawerContent — por puesto sembrado (C-004, L-12)', () => {
  type Fila = { module: string; canRead: boolean; canCreate: boolean; canUpdate: boolean; canDelete: boolean }

  /** Una fila del perfil: `rcud` con las iniciales de las acciones otorgadas. */
  const fila = (module: string, rcud = 'R'): Fila => ({
    module,
    canRead: rcud.includes('R'),
    canCreate: rcud.includes('C'),
    canUpdate: rcud.includes('U'),
    canDelete: rcud.includes('D'),
  })

  const conFilas = (filas: Fila[]) => {
    mockPermisos = filas
    const { puede } = permisosDesde(filas)
    mockCanDo.mockImplementation((m: string, a: 'read' | 'create' | 'update' | 'delete') => puede(m as never, a))
  }

  const PUESTOS: Record<string, Fila[]> = {
    Vendedor: [fila('MOD_VENTAS', 'RCUD'), fila('MOD_CLIENTES', 'RC'), fila('MOD_CATALOGO'), fila('CAP_VER_CANTIDADES_STOCK')],
    Depósito: [fila('MOD_VIAJES', 'RU'), fila('MOD_STOCK', 'RCU'), fila('MOD_PEDIDOS', 'RU'), fila('CAP_OPERAR_DEPOSITO')],
    Chofer: [fila('MOD_VIAJES', 'RU')],
    'Gerente de depósito': [
      fila('MOD_VIAJES', 'RU'),
      fila('MOD_STOCK', 'RCU'),
      fila('MOD_PEDIDOS', 'RU'),
      fila('CAP_OPERAR_DEPOSITO'),
      fila('CAP_VER_STOCK_OTROS_DEPOSITOS'),
      fila('CAP_PEDIR_TRANSFERENCIAS'),
    ],
  }

  const ESPERADO: Record<string, string[]> = {
    Vendedor: ['Inicio', 'Ventas', 'Clientes', 'Catálogo', 'Calendario', 'Reportes', 'Mi cuenta y contraseña'],
    // Lee viajes y no crea ventas: el menú lo trata como al chofer, más su stock. El Catálogo es otro módulo (MOD_CATALOGO), que el puesto sembrado no trae.
    Depósito: ['Inicio', 'Stock', 'Calendario', 'Logística', 'Mi cuenta y contraseña'],
    Chofer: ['Inicio', 'Calendario', 'Logística', 'Mi cuenta y contraseña'],
    'Gerente de depósito': ['Inicio', 'Stock', 'Calendario', 'Logística', 'Mi cuenta y contraseña'],
  }

  const visibles = () => APROBADOS.filter((n) => screen.queryByText(n) !== null)

  beforeEach(() => {
    mockRoles = ['Empleado']
  })

  it.each(Object.keys(PUESTOS))('el puesto %s ve lo que sus filas le dejan usar', (puesto) => {
    conFilas(PUESTOS[puesto])
    render(<CustomDrawerContent {...props()} />)

    expect(visibles()).toEqual(ESPERADO[puesto])
  })

  it('el rol no abre nada: un Administrador sin filas ve solo lo que el servidor no gatea', () => {
    mockRoles = ['Administrador', 'AdministradorSistemas', 'Gerencia']
    conFilas([])
    render(<CustomDrawerContent {...props()} />)

    expect(visibles()).toEqual(['Inicio', 'Calendario', 'Mi cuenta y contraseña'])
  })

  it('AdministradorSistemas ve todo el alcance porque el backend le manda el catálogo completo como filas', () => {
    mockRoles = ['AdministradorSistemas']
    conFilas([
      ...['MOD_VENTAS', 'MOD_COMPRAS', 'MOD_PROVEEDORES', 'MOD_CLIENTES', 'MOD_CATALOGO', 'MOD_STOCK', 'MOD_CC', 'MOD_PAGOS', 'MOD_VIAJES', 'MOD_PEDIDOS'].map((m) => fila(m, 'RCUD')),
      fila('CAP_AUTORIZAR_VENTA'),
    ])
    render(<CustomDrawerContent {...props()} />)

    expect(visibles()).toEqual(APROBADOS)
    expect(screen.getByText('Autorizaciones')).toBeTruthy()
  })
})
