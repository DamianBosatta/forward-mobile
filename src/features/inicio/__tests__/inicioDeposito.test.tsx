import React from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { StyleSheet } from 'react-native'
import { space } from '@/libs/theme'
import { render, screen, userEvent, within } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { crearQueryClient } from '@/core/query/queryClient'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { InicioDeposito } from '../components/InicioDeposito'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url) },
}))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useNavigation: () => ({ dispatch: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({
  DrawerActions: { openDrawer: jest.fn() },
  useNavigation: () => ({ dispatch: jest.fn() }),
  useFocusEffect: jest.fn(),
  useIsFocused: () => true,
}))
const mockAncho = jest.fn(() => 390)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockAncho(), height: 800, isTablet: mockAncho() >= 600, isSmall: false, isMedium: true, isLarge: false, scale: (n: number) => n }),
}))

const pend = (cantidad: number) => ({ cantidad, importes: [] })
const RESUMEN = { ventas: null, compras: { porRecibir: pend(2), porPagar: pend(0) }, autorizacionesPendientes: null }

function servidor(r: { dashboard?: unknown; inicio?: unknown; conteos?: unknown }) {
  mockGet.mockImplementation((url: string) => {
    const valor = url.includes('Dashboard/summary') ? r.dashboard : url.includes('Inicio/resumen') ? r.inicio : url.includes('preparacion/conteos') ? r.conteos : undefined
    if (valor instanceof Error) return Promise.reject(valor)
    return valor === undefined ? Promise.reject(new Error(`sin respuesta: ${url}`)) : Promise.resolve(valor)
  })
}
const conPermisos = (...modulos: string[]) =>
  useAuthStore.setState({ user: { id: 'u1', username: 'ana', nombre: 'Ana', roles: [], permissions: modulos.map((module) => ({ module, canRead: true })) } } as never)
const pintar = () => render(<QueryClientProvider client={crearQueryClient({ retry: false })}><InicioDeposito /></QueryClientProvider>)

afterEach(() => conTema('light'))

describe.each(TEMAS)('InicioDeposito (%s)', (tema) => {
  describe.each([['teléfono', 390], ['tablet', 1194]] as const)('en %s', (_n, ancho) => {
    beforeEach(() => {
      jest.clearAllMocks()
      conTema(tema)
      mockAncho.mockReturnValue(ancho)
    })

    it('con stock y compras: lo que está bajo el mínimo y lo que falta recibir, y cada fila abre su lista', async () => {
      conPermisos('MOD_STOCK', 'MOD_COMPRAS')
      servidor({ dashboard: { lowStockAlerts: 4 }, inicio: RESUMEN })
      pintar()
      const hero = await screen.findByTestId('deposito-hero')
      expect(within(hero).getByText('Bajo el mínimo')).toBeTruthy()
      // With a large system font the header date wraps instead of being cut.
      expect(screen.getByText(/^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) \d+ de /).props.numberOfLines).toBe(2)
      expect(within(hero).getByText('4 productos')).toBeTruthy()
      const user = userEvent.setup()
      await user.press(await screen.findByText('4 productos bajo el mínimo'))
      expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/inventario/stock')
      await user.press(await screen.findByText('2 compras confirmadas'))
      expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/compras?estado=Confirmado')
      expect(screen.queryByRole('button', { name: 'Nueva venta' })).toBeNull()
    })

    it('0 productos bajo el mínimo: "Todo en orden", nunca un 0 suelto', async () => {
      conPermisos('MOD_STOCK')
      servidor({ dashboard: { lowStockAlerts: 0 } })
      pintar()
      expect(await within(await screen.findByTestId('deposito-hero')).findByText('Todo en orden')).toBeTruthy()
      expect(screen.queryByText('Por recibir')).toBeNull()
    })

    it('stock negativo: con el permiso para mover stock lo avisa y abre el stock', async () => {
      conPermisos('MOD_STOCK', 'CAP_MOVER_STOCK')
      servidor({ dashboard: { lowStockAlerts: 4, negativeStock: 3, outOfStock: 9 } })
      pintar()
      const fila = await screen.findByText('3 productos con stock negativo')
      expect(screen.getByText('4 productos bajo el mínimo')).toBeTruthy()
      await userEvent.setup().press(fila)
      expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/inventario/stock')
    })

    it('stock negativo: quien además ve cantidades abre el stock ya filtrado a negativos', async () => {
      conPermisos('MOD_STOCK', 'CAP_MOVER_STOCK', 'CAP_VER_CANTIDADES_STOCK')
      servidor({ dashboard: { lowStockAlerts: 4, negativeStock: 3 } })
      pintar()
      const user = userEvent.setup()
      await user.press(await screen.findByText('3 productos con stock negativo'))
      expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/inventario/stock?negativos=true')
      await user.press(screen.getByText('4 productos bajo el mínimo'))
      expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/inventario/stock')
    })

    it.each([
      ['sin el permiso para mover stock, aunque el número llegue', ['MOD_STOCK'], 3],
      ['sin productos en negativo', ['MOD_STOCK', 'CAP_MOVER_STOCK'], 0],
      ['si el servidor no lo manda', ['MOD_STOCK', 'CAP_MOVER_STOCK'], null],
    ])('stock negativo: %s, no aparece', async (_caso, permisos, negativeStock) => {
      conPermisos(...permisos)
      servidor({ dashboard: { lowStockAlerts: 4, negativeStock } })
      pintar()
      expect(await screen.findByText('4 productos bajo el mínimo')).toBeTruthy()
      expect(screen.queryByText(/stock negativo/i)).toBeNull()
    })

    it('sin dato del servidor muestra "—"', async () => {
      conPermisos('MOD_STOCK')
      servidor({ dashboard: { lowStockAlerts: null } })
      pintar()
      expect(await within(await screen.findByTestId('deposito-hero')).findByText('—')).toBeTruthy()
    })

    it('mientras carga el stock muestra el bloque de carga', () => {
      conPermisos('MOD_STOCK')
      mockGet.mockImplementation(() => new Promise(() => {}))
      pintar()
      expect(screen.getByTestId('hero-cargando')).toBeTruthy()
    })

    it('si el stock falla lo dice con "Reintentar" y no inventa una cifra', async () => {
      conPermisos('MOD_STOCK')
      servidor({ dashboard: new Error('boom') })
      pintar()
      expect(await screen.findByText('No se pudo cargar el stock.')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Reintentar stock' })).toBeTruthy()
      expect(screen.queryByTestId('deposito-hero')).toBeNull()
    })

    it('solo con Compras no pide ni dibuja el stock', async () => {
      conPermisos('MOD_COMPRAS')
      servidor({ inicio: RESUMEN })
      pintar()
      expect(await screen.findByText('2 compras confirmadas')).toBeTruthy()
      expect(screen.queryByTestId('deposito-hero')).toBeNull()
      expect(mockGet.mock.calls.some(([u]) => String(u).includes('Dashboard/summary'))).toBe(false)
    })

    describe('MV-13: "Para preparar" lleva al tablero de picking', () => {
      const conPicking = (...extra: string[]) => conPermisos('MOD_STOCK', 'MOD_VIAJES', 'CAP_OPERAR_DEPOSITO', ...extra)

      it('con permiso de picking muestra cuántos pedidos hay para preparar hoy y abre el tablero', async () => {
        conPicking()
        servidor({ dashboard: { lowStockAlerts: 0 }, conteos: { columnas: [{ clave: 'Confirmada', cantidad: 12 }, { clave: 'EnPreparacion', cantidad: 5 }] } })
        pintar()
        const fila = await screen.findByText('12 pedidos para preparar hoy')
        const hoy = mockGet.mock.calls.map(([u]) => String(u)).find((u) => u.includes('preparacion/conteos')) ?? ''
        expect(hoy).toMatch(/FechaDesde=\d{4}-\d{2}-\d{2}/)
        await userEvent.setup().press(fila)
        expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/logistica/picking')
      })

      it('sin pedidos dice que no hay nada, nunca un 0 suelto', async () => {
        conPicking()
        servidor({ dashboard: { lowStockAlerts: 0 }, conteos: { columnas: [] } })
        pintar()
        expect(await screen.findByText('Nada para preparar hoy')).toBeTruthy()
      })

      it('si el conteo falla lo dice con "Reintentar"', async () => {
        conPicking()
        servidor({ dashboard: { lowStockAlerts: 0 }, conteos: new Error('boom') })
        pintar()
        expect(await screen.findByText('No se pudo cargar lo que hay para preparar.')).toBeTruthy()
        expect(screen.getByRole('button', { name: 'Reintentar para preparar' })).toBeTruthy()
      })

      it('sin permiso de picking no se muestra ni se consulta', async () => {
        conPermisos('MOD_STOCK')
        servidor({ dashboard: { lowStockAlerts: 0 } })
        pintar()
        await screen.findByTestId('deposito-hero')
        expect(screen.queryByText('Para preparar')).toBeNull()
        expect(mockGet.mock.calls.some(([u]) => String(u).includes('preparacion/conteos'))).toBe(false)
      })
    })

    it('sin Stock ni Compras: estado de sin permiso, sin tableros', () => {
      conPermisos('MOD_CLIENTES')
      servidor({})
      pintar()
      expect(screen.getByText('Tu usuario no tiene tableros para mostrar')).toBeTruthy()
      expect(screen.queryByTestId('deposito-hero')).toBeNull()
    })
  })
})

describe('InicioDeposito: on a tablet the primary action sits in the top bar', () => {
  it('beside the greeting, keeping the date, and opens a new sale', async () => {
    mockAncho.mockReturnValue(1194)
    useAuthStore.setState({ user: { id: 'u1', username: 'u', nombre: 'Ana', roles: [], permissions: [{ module: 'MOD_VENTAS', canRead: true, canCreate: true }] } } as never)
    servidor({})
    pintar()
    const accion = within(screen.getByTestId('topbar-accion')).getByRole('button', { name: 'Nueva venta' })
    expect(screen.getByText(/^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) \d+ de /)).toBeTruthy()
    await userEvent.press(accion)
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/nueva', { dangerouslySingular: true })
  })
})

it.each([[390, {}], [768, { width: '100%', maxWidth: 640, alignSelf: 'center' }], [1194, { width: '100%', maxWidth: 640, alignSelf: 'center' }]])(
  'a %i px las filas van en la columna de tablet; en teléfono, como siempre',
  async (ancho, columna) => {
    jest.clearAllMocks()
    mockAncho.mockReturnValue(ancho)
    conPermisos('MOD_STOCK')
    servidor({ dashboard: { lowStockAlerts: 1 } })
    pintar()
    await screen.findByTestId('deposito-stock')

    const { padding, gap, paddingBottom, ...resto } = StyleSheet.flatten(screen.getByTestId('deposito-scroll').props.contentContainerStyle)
    expect({ padding, gap, paddingBottom }).toEqual({ padding: space[4], gap: space[5], paddingBottom: expect.any(Number) })
    expect(resto).toEqual(columna)
  },
)
