import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { radii, themeColors } from '@/libs/theme'
import { BuscarScreen } from '../BuscarScreen'
import { clientesConCuenta, seccionesVisibles } from '../lib/secciones'
import { cajaDe } from '@/core/ui/fw/__testing__/tema'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url) },
}))


const mockPush = jest.fn()
const mockBack = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
}))

let mockPermisos: string[] = []
// 'MOD_X' otorga lectura; 'MOD_X:create' otorga esa acción.
const mockCanDo = (modulo: string, accion = 'read') => mockPermisos.includes(accion === 'read' ? modulo : `${modulo}:${accion}`)
jest.mock('@/core/auth/RequirePermission', () => ({
  usePermissions: () => ({ canDo: (m: string, a?: string) => mockCanDo(m, a) }),
}))

const CLIENTE = {
  id: 'c1',
  razonSocial: 'Abel SRL',
  direccion: 'Tarantino 1898',
  nombreFantasia: 'Autoservicio Abel',
  activo: true,
  saldoAmount: 214560,
  puedeVerSaldo: true,
  puedeVerCuentaCorriente: true,
  tieneDeudaVencida: true,
  deudaVencidaAmount: 84300,
}
const VENTA = {
  id: 'v1',
  codigoPedido: 'A00419',
  razonSocialCliente: 'Abel SRL',
  direccionCliente: 'Tarantino 1898',
  fecha: new Date().toISOString(),
  estado: 'EnPreparacion',
  tipoOperacion: 2,
  totalAmount: 88738.89,
}

function paginado(items: unknown[]) {
  return { items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1, hasNextPage: false }
}

function pintar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><BuscarScreen /></QueryClientProvider>)
}
const urls = () => mockGet.mock.calls.map(([u]) => String(u))

beforeEach(() => {
  jest.clearAllMocks()
  mockPermisos = ['MOD_CLIENTES', 'MOD_VENTAS', 'MOD_CC']
  mockGet.mockImplementation((url: string) =>
    Promise.resolve(url.includes('/Ventas?') ? paginado([VENTA]) : paginado([CLIENTE])))
})

describe('seccionesVisibles / clientesConCuenta', () => {
  it('cada sección aparece solo si el usuario lee su módulo', () => {
    expect(seccionesVisibles((m) => m === 'MOD_CLIENTES')).toEqual({ clientes: true, ventas: false, cuentas: false })
    expect(seccionesVisibles((m) => m === 'MOD_CC')).toEqual({ clientes: false, ventas: false, cuentas: true })
    expect(seccionesVisibles((m) => m === 'MOD_PEDIDOS')).toEqual({ clientes: false, ventas: true, cuentas: false })
  })

  it('el chofer no ve la sección de ventas aunque las lea', () => {
    expect(seccionesVisibles((m, a) => m === 'MOD_VIAJES' || (m === 'MOD_VENTAS' && a === 'read')).ventas).toBe(false)
  })

  it('la cuenta corriente solo lista clientes con cuenta y saldo visibles', () => {
    const a = { ...CLIENTE, id: 'a' }
    const b = { ...CLIENTE, id: 'b', puedeVerCuentaCorriente: false }
    const c = { ...CLIENTE, id: 'c', puedeVerSaldo: false }
    expect(clientesConCuenta([a, b, c] as never).map((x) => x.id)).toEqual(['a'])
  })
})

describe('Buscar', () => {
  it('el campo es una pastilla gris sin borde', () => {
    pintar()
    expect(cajaDe(screen.getByLabelText('Buscar'))).toMatchObject({ borderRadius: radii.pastilla, backgroundColor: themeColors.light.surfaceAlt })
    expect(cajaDe(screen.getByLabelText('Buscar')).borderWidth ?? 0).toBe(0)
  })

  it('sin texto no consulta nada', async () => {
    pintar()
    expect(screen.getByText('Escribí al menos 2 letras para buscar.')).toBeTruthy()
    expect(screen.getByText('La búsqueda solo muestra lo que tu usuario puede ver.')).toBeTruthy()
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('el lector de pantalla anuncia "Buscar" como encabezado aunque el campo ocupe el lugar del título', () => {
    pintar()
    expect(screen.getByRole('header', { name: 'Buscar' })).toBeTruthy()
  })

  it('el campo va dentro de la barra superior, en la fila del botón de volver (propuesta de Cuenta, frame 14)', () => {
    pintar()
    const campo = screen.getByLabelText('Buscar')
    // El ancestro más cercano del campo que también tiene el botón de volver es la fila de 64 de la barra.
    let fila: any = campo.parent
    while (fila && !within(fila).queryByRole('button', { name: 'Volver' })) fila = fila.parent
    expect(StyleSheet.flatten(fila.props.style).minHeight).toBe(64)
    let barra: any = fila
    while (barra && StyleSheet.flatten(barra.props.style ?? {}).backgroundColor !== themeColors.light.topBar) barra = barra.parent
    expect(barra).toBeTruthy()
  })

  it('un presupuesto se muestra con su número', async () => {
    mockGet.mockImplementation((url: string) =>
      Promise.resolve(url.includes('/Ventas?') ? paginado([{ ...VENTA, codigoPedido: null, codigoPresupuesto: 'P-00003', tipoOperacion: 1, estado: 'Pendiente' }]) : paginado([CLIENTE])))
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
    expect(await within(await screen.findByTestId('buscar-ventas')).findByText('Presupuesto P-00003')).toBeTruthy()
  })

  it('con permisos de todo muestra clientes, ventas y cuenta corriente, y cada fila abre su pantalla', async () => {
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')

    const clientes = await screen.findByTestId('buscar-clientes')
    const ventas = await screen.findByTestId('buscar-ventas')
    const cuentas = await screen.findByTestId('buscar-cuentas')
    expect(await within(clientes).findByText('CLIENTES · 1')).toBeTruthy()
    expect(await within(ventas).findByText('Pedido A00419')).toBeTruthy()
    expect(urls().some((u) => u.startsWith('/api/v1/socios-comerciales') && u.includes('searchTerm=Tarantino'))).toBe(true)
    expect(urls().some((u) => u.startsWith('/api/v1/Ventas?') && u.includes('searchTerm=Tarantino'))).toBe(true)

    expect(within(clientes).getByText('CLIENTES · 1')).toBeTruthy()
    await userEvent.press(within(clientes).getByRole('button', { name: 'Tarantino 1898, Autoservicio Abel' }))
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/socios/[id]', params: { id: 'c1' } })

    expect(within(ventas).getByText('Pedido A00419')).toBeTruthy()
    // El chip sale del estado por nombre (X11).
    expect(within(ventas).getByLabelText('Estado: En preparación')).toBeTruthy()
    await userEvent.press(within(ventas).getByRole('button', { name: /Pedido A00419/ }))
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/ventas/v1')

    expect(within(cuentas).getByText('$ 214.560,00')).toBeTruthy()
    expect(within(cuentas).getByText('Vencido $ 84.300,00')).toBeTruthy()
    await userEvent.press(within(cuentas).getByRole('button', { name: /Cuenta de Tarantino 1898/ }))
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/cuentas/[id]', params: { id: 'c1' } })
  })

  describe('Vender al cliente encontrado (T4c, lienzo ResBuscar)', () => {
    it('con permiso para crear, la fila del cliente ofrece Vender con ese cliente', async () => {
      mockPermisos = ['MOD_CLIENTES', 'MOD_VENTAS', 'MOD_VENTAS:create']
      pintar()
      await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
      const clientes = await screen.findByTestId('buscar-clientes')
      await userEvent.press(await within(clientes).findByRole('button', { name: 'Vender a Tarantino 1898' }))
      expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/ventas/nueva?clienteId=c1')
    })

    it.each([
      ['sin permiso para crear ventas', ['MOD_CLIENTES', 'MOD_VENTAS']],
    ])('%s no hay Vender y la fila sigue abriendo la ficha', async (_n, permisos) => {
      mockPermisos = permisos
      pintar()
      await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
      const clientes = await screen.findByTestId('buscar-clientes')
      await within(clientes).findByText('CLIENTES · 1')
      expect(within(clientes).queryByRole('button', { name: /^Vender/ })).toBeNull()
      await userEvent.press(within(clientes).getByRole('button', { name: 'Tarantino 1898, Autoservicio Abel' }))
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/socios/[id]', params: { id: 'c1' } })
    })
  })

  it('sin Cuentas corrientes esa sección no aparece ni se consulta', async () => {
    mockPermisos = ['MOD_CLIENTES', 'MOD_VENTAS']
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')

    expect(await screen.findByTestId('buscar-clientes')).toBeTruthy()
    expect(screen.queryByTestId('buscar-cuentas')).toBeNull()
  })

  it('solo con Cuentas corrientes no muestra clientes ni ventas', async () => {
    mockPermisos = ['MOD_CC']
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')

    expect(await screen.findByTestId('buscar-cuentas')).toBeTruthy()
    expect(screen.queryByTestId('buscar-clientes')).toBeNull()
    expect(screen.queryByTestId('buscar-ventas')).toBeNull()
    expect(urls().some((u) => u.startsWith('/api/v1/Ventas?'))).toBe(false)
  })

  it('sin ningún módulo avisa y no consulta', async () => {
    mockPermisos = []
    pintar()
    expect(screen.getByText('Tu usuario no tiene acceso a ningún módulo para buscar.')).toBeTruthy()
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('sin coincidencias lo dice por sección', async () => {
    mockGet.mockImplementation(() => Promise.resolve(paginado([])))
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'zzz')

    const ventas = await screen.findByTestId('buscar-ventas')
    expect(await within(ventas).findByText('Sin resultados.')).toBeTruthy()
  })

  it('el botón de atrás vuelve', async () => {
    pintar()
    await userEvent.press(screen.getByLabelText('Volver'))
    expect(mockBack).toHaveBeenCalled()
  })
})

describe('Buscar como venta (propuesta Cuenta, frames 14 a 17)', () => {
  const estilo = (el: { props: { style?: unknown } }) => (StyleSheet.flatten(el.props.style as never) ?? {}) as Record<string, unknown>

  it('antes de escribir: la lupa en círculo con el pedido de 2 letras y la línea de permisos', () => {
    pintar()
    const antes = screen.getByTestId('buscar-antes')
    expect(within(antes).getByText('Escribí al menos 2 letras para buscar.')).toBeTruthy()
    expect(screen.getByText('La búsqueda solo muestra lo que tu usuario puede ver.')).toBeTruthy()
  })

  it('cada resultado es una fila suelta con el radio de tarjeta, sin borde ni sombra', async () => {
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
    const clientes = await screen.findByTestId('buscar-clientes')
    await within(clientes).findByText('CLIENTES · 1')
    const tarjeta = within(clientes).getByTestId('tarjeta-seccion')
    const suelta = tarjeta.children[0] as never
    expect(estilo(suelta)).toEqual(expect.objectContaining({ backgroundColor: themeColors.light.surface, borderRadius: radii.tarjetaPlana }))
    expect(estilo(suelta).borderWidth ?? 0).toBe(0)
    const fila = within(tarjeta).getByRole('button', { name: 'Tarantino 1898, Autoservicio Abel' })
    expect(estilo(fila).elevation).toBeUndefined()
    expect(estilo(fila).shadowOpacity).toBeUndefined()
  })

  it('"Vender" (con permiso de crear ventas) va dentro de la fila del cliente', async () => {
    mockPermisos = ['MOD_CLIENTES', 'MOD_VENTAS', 'MOD_VENTAS:create']
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
    const fila = await screen.findByTestId('fila-cliente-c1')
    expect(within(fila).getByRole('button', { name: 'Vender a Tarantino 1898' })).toBeTruthy()
    expect(within(fila).getByRole('button', { name: 'Tarantino 1898, Autoservicio Abel' })).toBeTruthy()
  })

  it('importes tabulares y el vencido en rojo con su texto', async () => {
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
    const ventas = await screen.findByTestId('buscar-ventas')
    const importe = await within(ventas).findByText('$ 88.738,89')
    expect(estilo(importe).fontVariant).toEqual(['tabular-nums'])
    const cuentas = screen.getByTestId('buscar-cuentas')
    expect(estilo(within(cuentas).getByText('$ 214.560,00')).fontVariant).toEqual(['tabular-nums'])
    expect(estilo(within(cuentas).getByText('Vencido $ 84.300,00'))).toEqual(expect.objectContaining({ color: themeColors.light.danger, fontWeight: '700' }))
  })

  it('mientras busca, un esqueleto de fila por sección', async () => {
    mockGet.mockReturnValue(new Promise(() => {}))
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
    const ventas = await screen.findByTestId('buscar-ventas')
    expect(within(ventas).getByTestId('esqueleto-fila')).toBeTruthy()
  })
})

describe('Buscar: revisión visual (MB-2, MB-9, MB-17, MB-18)', () => {
  const estiloDe = (el: { props: { style?: unknown } }) => (StyleSheet.flatten(el.props.style as never) ?? {}) as Record<string, unknown>
  const conAncho = (width: number) =>
    jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width, height: 900, scale: 1, fontScale: 1 })
  afterEach(() => jest.restoreAllMocks())

  it('MB-17: en tablet vertical las secciones van una debajo de la otra; en horizontal, en columnas', async () => {
    conAncho(768)
    const r = pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
    expect(estiloDe(await screen.findByTestId('buscar-resultados')).flexDirection).toBe('column')
    r.unmount()

    jest.restoreAllMocks()
    conAncho(1024)
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
    expect(estiloDe(await screen.findByTestId('buscar-resultados')).flexDirection).toBe('row')
  })

  it('MB-2: en Ventas la línea de apoyo es el nombre del cliente y no repite la dirección', async () => {
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
    const ventas = await screen.findByTestId('buscar-ventas')
    await within(ventas).findByText('Pedido A00419')
    expect(within(ventas).getByText(/^Abel SRL · /)).toBeTruthy()
    expect(within(ventas).queryByText(/Tarantino 1898/)).toBeNull()
  })

  it('P15: la fecha de la venta es la fecha corta de la app ("9 nov"), no "Hoy" ni "lun 9 de noviembre"', async () => {
    const original = VENTA.fecha
    VENTA.fecha = '2026-11-09T15:00:00Z'
    try {
      pintar()
      await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
      const ventas = await screen.findByTestId('buscar-ventas')
      await within(ventas).findByText('Pedido A00419')
      expect(within(ventas).getByText('Abel SRL · 9 nov')).toBeTruthy()
    } finally {
      VENTA.fecha = original
    }
  })

  it('MB-2: el título de la fila (la dirección) admite dos líneas antes de cortarse', async () => {
    pintar()
    await userEvent.type(screen.getByLabelText('Buscar'), 'Tarantino')
    const clientes = await screen.findByTestId('buscar-clientes')
    expect((await within(clientes).findAllByText('Tarantino 1898'))[0].props.numberOfLines).toBe(2)
  })

  it('MB-9: el campo pide "Cliente, venta o cuenta"', () => {
    pintar()
    expect(screen.getByPlaceholderText('Cliente, venta o cuenta')).toBeTruthy()
  })

  it('MB-18: la línea de permisos va centrada, igual que el pedido de letras', () => {
    pintar()
    expect(estiloDe(screen.getByText('La búsqueda solo muestra lo que tu usuario puede ver.')).textAlign).toBe('center')
  })
})
