import React from 'react'
import { act, render, screen, waitFor } from '@testing-library/react-native'
import { QueryClientProvider } from '@tanstack/react-query'
import { crearQueryClient } from '@/core/query/queryClient'
import { useAvisosEnVivo } from '@/core/realtime/useAvisosEnVivo'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useDeudasResumen } from '@/features/cuentas/api/queries'
import { useDashboardResumen, useResumenInicio } from '@/features/inicio/api/queries'
import { useInfiniteCatalogo } from '@/libs/api-client/catalogo'
import { useHojasDeRuta } from '@/libs/api-client/logistica'
import { useAvisosNoLeidosQuery } from '@/libs/api-client/notificaciones'
import { useInfiniteSocios, useLocalidades } from '@/libs/api-client/socios'
import { useInfiniteVentas } from '@/libs/api-client/ventas'
import { VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { producto } from '../__testing__/producto'

const mockGet = jest.fn()
const mockPost = jest.fn()
const mockPut = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a) },
}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }) }))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))

jest.setTimeout(30000)

const venta = {
  venta: {
    id: 'b9', clienteId: 'c7', version: 4, estado: 1, tipoOperacion: 1, porcentajeDescuento: 5, metodoEntrega: 2,
    metodoEntregaNombre: 'RetiroEnLocal', fechaEntrega: null, cargoFleteAmount: 0, observaciones: '',
  },
  detalles: [{ id: 'i1', productoId: 'p1', productoNombre: 'Pala', cantidad: 3, precioUnitario: 2496, porcentajeDescuentoItem: 0, stockDisponible: 0 }],
  bultos: [],
}
const VACIA = { items: [], hasNextPage: false, totalCount: 0, noLeidas: 0 }
const VISTA_PREVIA = '/api/v1/Ventas/vista-previa'
const SIMULACION = '/api/v1/comisiones/simulacion'
const ALCANZA_STOCK = '/api/v1/Stocks/disponibilidad'

/** Lo que queda montado debajo de la venta (Inicio y las pestañas ya visitadas), con los hooks reales: sus claves son las de producción. */
function PantallasDeAbajo() {
  useInfiniteVentas()
  useResumenInicio(true)
  useDashboardResumen(true)
  useDeudasResumen(true)
  useInfiniteSocios()
  useLocalidades()
  useInfiniteCatalogo()
  useHojasDeRuta()
  useAvisosNoLeidosQuery(true, 0)
  return null
}
/** El pedido que hace cada consulta de `PantallasDeAbajo`. */
const DE_ABAJO = [
  '/api/v1/Ventas?', '/api/v1/Inicio/resumen', '/api/v1/Dashboard/summary', '/api/v1/deudas/resumen', '/api/v1/socios-comerciales?',
  '/api/v1/socios-comerciales/localidades', '/api/v1/catalogo?', '/api/v1/Logistica/hojas-ruta', '/api/v1/Notificaciones?',
]
const CATALOGO_COMPLETO = '/api/v1/Productos/catalogo-stock'

type Avisar = (avisos: { tipo: string; id: string | null }[]) => void

function montar() {
  let avisar: Avisar = () => undefined
  const gestor = { suscribirAvisos: (o: { alAvisos: Avisar }) => { avisar = o.alAvisos; return () => undefined } }
  const qc = crearQueryClient({ retry: false })
  function App({ activa, abierta }: { activa: boolean; abierta: boolean }) {
    useAvisosEnVivo(true, gestor as never)
    return (
      <>
        <PantallasDeAbajo />
        {abierta ? <VentaNuevaPantalla abrir={{ modo: 'retomar', ventaId: 'b9', tipo: 'Pedido' }} activa={activa} /> : null}
      </>
    )
  }
  const arbol = (activa: boolean, abierta = true) => <QueryClientProvider client={qc}><App activa={activa} abierta={abierta} /></QueryClientProvider>
  const r = render(arbol(true))
  return {
    avisar: async (...avisos: { tipo: string; id: string | null }[]) => { await act(async () => { avisar(avisos) }); await asentar() },
    /** La pantalla de la venta queda montada en el cajón, pero se ve otra. */
    irAOtraPantalla: async () => { r.rerender(arbol(false)); await asentar() },
    cerrarLaVenta: async () => { r.rerender(arbol(false, false)); await asentar() },
  }
}

const asentar = () => act(async () => { await new Promise((ok) => setTimeout(ok, 60)) })
/** Todo lo que se pidió, salvo los autoguardados. */
const pedidos = () => [...mockGet.mock.calls, ...mockPost.mock.calls].map(([u]) => u as string)
const olvidar = () => { mockGet.mockClear(); mockPost.mockClear() }
const es = (prefijo: string) => (u: string) => (prefijo.endsWith('?') ? u.startsWith(prefijo) : u.split('?')[0] === prefijo)
const cuantos = (prefijo: string) => pedidos().filter(es(prefijo)).length
/** Las pantallas de abajo se pidieron enteras y ninguna consulta salió dos veces. */
function esperarUnRefrescoDeAbajo() {
  const p = pedidos()
  expect(DE_ABAJO.filter((u) => !p.some(es(u)))).toEqual([])
  expect(p.filter((u, i) => p.indexOf(u) !== i)).toEqual([])
}

async function abrirLaVenta() {
  const app = montar()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar a entrega' })).toBeEnabled())
  // La comisión estimada espera 600 ms desde el último cambio.
  await waitFor(() => expect(cuantos(SIMULACION)).toBe(1), { timeout: 3000 })
  await asentar()
  expect(mockPut).not.toHaveBeenCalled()
  olvidar()
  return app
}

/** Cambia la cantidad, espera el autoguardado y llega el aviso que el servidor también le manda a quien guardó. */
async function autoguardar(app: ReturnType<typeof montar>, n: number, id = 'b9') {
  act(() => useCarritoVenta.setState((c) => ({ lineas: c.lineas.map((l) => ({ ...l, cantidad: 3 + n })) })))
  await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(n), { timeout: 3000 })
  await app.avisar({ tipo: 'venta', id })
}

beforeEach(() => {
  useAuthStore.setState({ user: { roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10, comisionActiva: true, porcentajeComision: 3 } as never })
  useCarritoVenta.setState({ lineas: [] })
  mockPost.mockReset().mockImplementation((url: string) => Promise.resolve(url === SIMULACION
    ? { comisionActiva: true, montoCobro: 100, montoComision: 5, porcentajePonderado: 5, esMixta: false, lineas: [] } : {}))
  mockPut.mockReset().mockImplementation((_u: string, b: { version: number }) => Promise.resolve({ ventaId: 'b9', version: b.version + 1, message: 'ok' }))
  mockGet.mockReset().mockImplementation((url: string) => {
    if (url === '/api/v1/Ventas/b9') return Promise.resolve(venta)
    if (url === '/api/v1/socios-comerciales/c7') return Promise.resolve({ id: 'c7', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })
    if (url.startsWith(CATALOGO_COMPLETO)) return Promise.resolve({ items: [producto()], hasNextPage: false })
    if (url === '/api/v1/Ventas/con-factura-por-defecto') return Promise.resolve({ ventaConFacturaPorDefecto: false })
    if (url === '/api/v1/Ventas/borradores/mios') return Promise.resolve([{ id: 'b9', tipoOperacion: 'Pedido' }])
    if (url.endsWith('/localidades') || url.includes('/hojas-ruta')) return Promise.resolve([])
    return Promise.resolve(DE_ABAJO.some((u) => es(u)(url)) ? VACIA : null)
  })
})

describe('editar una venta rápido no vuelve a pedir las pantallas de abajo (límite de 200 pedidos por minuto)', () => {
  it('con cada autoguardado propio solo se piden los totales y el stock de lo que cambió, y la versión sigue avanzando', async () => {
    const app = await abrirLaVenta()
    const porAutoguardado: string[][] = []
    for (const n of [1, 2, 3, 4]) {
      olvidar()
      await autoguardar(app, n)
      porAutoguardado.push(pedidos().sort())
      // Los totales son los de lo que hay en pantalla.
      expect(mockPost.mock.calls.find(([u]) => u === VISTA_PREVIA)?.[1].items).toMatchObject([{ productoId: 'p1', cantidad: 3 + n }])
    }
    expect(porAutoguardado).toEqual([1, 2, 3, 4].map(() => [VISTA_PREVIA, SIMULACION, ALCANZA_STOCK].sort()))
    expect(mockPut.mock.calls.map(([, b]) => b.version)).toEqual([4, 5, 6, 7])
  })

  it('el id del aviso puede venir con otras mayúsculas', async () => {
    const app = await abrirLaVenta()
    await app.avisar({ tipo: 'venta', id: 'B9' })
    expect(pedidos()).toEqual([])
  })

  it.each([
    ['queda montada en el menú lateral', 'irAOtraPantalla'],
    ['se cierra', 'cerrarLaVenta'],
  ] as const)('al volver a la pantalla de abajo trae lo nuevo, una vez por consulta: la venta %s', async (_n, salir) => {
    const app = await abrirLaVenta()
    for (const n of [1, 2, 3]) await autoguardar(app, n)
    olvidar()
    await app[salir]()
    esperarUnRefrescoDeAbajo()
    expect(cuantos(CATALOGO_COMPLETO)).toBe(0)
  })

  it('sin autoguardados, salir de la venta no vuelve a pedir nada', async () => {
    const app = await abrirLaVenta()
    await app.cerrarLaVenta()
    expect(pedidos()).toEqual([])
  })
})

describe('lo que cambian otros se sigue viendo en el momento', () => {
  it.each([
    ['otra venta', { tipo: 'venta', id: 'v-de-otro' }],
    ['un resumen del servidor sin id', { tipo: 'venta', id: null }],
  ])('%s refresca lo que se ve, con la venta abierta', async (_n, aviso) => {
    const app = await abrirLaVenta()
    // En el mismo lote que el propio: solo el propio se deja para después.
    await app.avisar({ tipo: 'venta', id: 'b9' }, aviso)
    esperarUnRefrescoDeAbajo()
  })

  it('un cambio de esa misma venta refresca lo que se ve cuando ya se está en otra pantalla', async () => {
    const app = await abrirLaVenta()
    await app.irAOtraPantalla()
    expect(pedidos()).toEqual([])
    await app.avisar({ tipo: 'venta', id: 'b9' })
    esperarUnRefrescoDeAbajo()
  })

  it('un cambio de stock o de un socio refresca lo suyo', async () => {
    const app = await abrirLaVenta()
    await app.avisar({ tipo: 'stock', id: 'p1' }, { tipo: 'socio', id: 'c1' })
    expect(cuantos('/api/v1/catalogo?')).toBe(1)
    expect(cuantos('/api/v1/socios-comerciales?')).toBe(1)
  })
})
