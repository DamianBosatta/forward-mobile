import React from 'react'
import { StyleSheet } from 'react-native'
import { act, render, screen } from '@testing-library/react-native'
import { MutationObserver, QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { registrarColaEnDisco } from '@/core/offline/colasEnDisco'
import { OfflineBanner } from '../OfflineBanner'
import { TopBar } from '../fw'

let mockConectado = false
let mockRuta = '/'
jest.mock('@/core/utils/useNetworkStatus', () => ({ useNetworkStatus: () => ({ isConnected: mockConectado }) }))
jest.mock('expo-router', () => ({ usePathname: () => mockRuta }))
// El aviso no cambia el margen superior del sistema: estas pruebas usan el contexto real de márgenes.
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context'))
const { SafeAreaInsetsContext, useSafeAreaInsets } = jest.requireActual('react-native-safe-area-context')
const INSETS = { top: 30, bottom: 10, left: 0, right: 0 }

const TEXTO = /Sin conexión - Modo lectura/

/** Igual que app/_layout.tsx: las pantallas (con su TopBar) van dentro de OfflineBanner. */
let qc = new QueryClient()
const pintar = (hijo: React.ReactElement = <TopBar title="Stock" />) =>
  render(
    <QueryClientProvider client={qc}>
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <OfflineBanner>{hijo}</OfflineBanner>
      </SafeAreaInsetsContext.Provider>
    </QueryClientProvider>,
  )

describe('OfflineBanner', () => {
  beforeEach(() => { qc = new QueryClient(); mockConectado = false; mockRuta = '/' })

  it('en una pantalla de solo lectura sin señal sigue mostrando el aviso', () => {
    mockRuta = '/inventario/stock'
    pintar()
    expect(screen.getByText(TEXTO)).toBeTruthy()
  })

  it('va en el flujo, no flotando: no tapa el encabezado de la pantalla', () => {
    mockRuta = '/inventario/stock'
    pintar()
    const estilo = StyleSheet.flatten(screen.getByTestId('aviso-sin-conexion').props.style)
    expect(estilo.position).not.toBe('absolute')
  })

  it('no se muestra en la consola del chofer: ahí el trabajo se encola y ella avisa', () => {
    mockRuta = '/logistica/consola'
    pintar()
    expect(screen.queryByText(TEXTO)).toBeNull()
  })

  it('no se muestra en la venta nueva, que también vende sin señal', () => {
    mockRuta = '/ventas/nueva'
    pintar()
    expect(screen.queryByText(TEXTO)).toBeNull()
  })

  it('con señal no se muestra en ninguna pantalla', () => {
    mockConectado = true
    pintar()
    expect(screen.queryByText(TEXTO)).toBeNull()
  })
})

describe('OfflineBanner debajo de la barra (propuesta de Inicio, frame 10)', () => {
  const { Text } = jest.requireActual('react-native')
  let montajes = 0
  function Pantalla() {
    React.useEffect(() => { montajes += 1 }, [])
    const { top } = useSafeAreaInsets()
    return (
      <>
        <TopBar title="Stock" />
        <Text testID="pantalla">{`arriba ${top}`}</Text>
      </>
    )
  }
  beforeEach(() => { qc = new QueryClient(); montajes = 0; mockConectado = false; mockRuta = '/inventario/stock' })

  it('sin señal nada va arriba de la barra: la barra pone el margen del sistema y el aviso va después; la pantalla conserva su margen (los modales lo necesitan)', () => {
    pintar(<Pantalla />)
    const orden = screen.toJSON() as unknown as { children: { props: { testID?: string; style?: unknown } }[] }
    const barra = StyleSheet.flatten(orden.children[0].props.style as never) as { paddingTop?: number }
    expect(barra.paddingTop).toBe(INSETS.top)
    expect(orden.children[1].props.testID).toBe('aviso-sin-conexion')
    expect(StyleSheet.flatten(screen.getByTestId('aviso-sin-conexion').props.style).paddingTop).toBeLessThan(INSETS.top)
    expect(screen.getByTestId('pantalla').props.children).toBe('arriba 30')
  })

  it('en la consola del chofer y en la venta nueva sigue oculto y la pantalla conserva su margen', () => {
    for (const ruta of ['/logistica/consola', '/ventas/nueva']) {
      mockRuta = ruta
      const r = pintar(<Pantalla />)
      expect(screen.queryByText(TEXTO)).toBeNull()
      expect(screen.getByTestId('pantalla').props.children).toBe('arriba 30')
      r.unmount()
    }
  })

  it('con señal no hay aviso y la pantalla conserva su margen', () => {
    mockConectado = true
    pintar(<Pantalla />)
    expect(screen.queryByText(TEXTO)).toBeNull()
    expect(screen.getByTestId('pantalla').props.children).toBe('arriba 30')
  })

  it('perder la señal no vuelve a montar la pantalla (no se pierde la navegación)', () => {
    mockConectado = true
    const r = pintar(<Pantalla />)
    mockConectado = false
    r.rerender(
      <QueryClientProvider client={qc}>
        <SafeAreaInsetsContext.Provider value={INSETS}>
          <OfflineBanner><Pantalla /></OfflineBanner>
        </SafeAreaInsetsContext.Provider>
      </QueryClientProvider>,
    )
    expect(screen.getByText(TEXTO)).toBeTruthy()
    expect(montajes).toBe(1)
  })
})

describe('OfflineBanner: acciones que esperan señal guardadas en el teléfono (S10)', () => {
  const TEXTO_ESPERA = /esperan? señal/
  /** Una cola de mentira, con la forma que registran las de verdad. */
  const crearCola = (nombre: string, rutaConAvisoPropio?: string) => {
    let cuantas: Record<string, number> = {}
    const oyentes = new Set<() => void>()
    registrarColaEnDisco({
      nombre, rutaConAvisoPropio,
      suscribir: (o) => { oyentes.add(o); return () => { oyentes.delete(o) } },
      contar: (usuarioId) => ({ salenSolas: cuantas[usuarioId] ?? 0, paraRevisar: 7 }),
    })
    return (n: number, usuarioId = 'u1') => { cuantas = { ...cuantas, [usuarioId]: n }; oyentes.forEach((o) => o()) }
  }
  let ventas: ReturnType<typeof crearCola>
  let consola: ReturnType<typeof crearCola>
  beforeEach(() => {
    qc = new QueryClient(); mockConectado = false; mockRuta = '/inventario/stock'
    useAuthStore.setState({ user: { id: 'u1' } } as never)
    ventas = crearCola('ventas'); consola = crearCola('consola', '/logistica/consola')
  })
  afterEach(() => { onlineManager.setOnline(true) })

  it('sin nada guardado no se muestra el aviso', () => {
    pintar()
    expect(screen.queryByTestId('aviso-acciones-en-espera')).toBeNull()
  })

  it('no cuenta lo que no está en el disco: una mutación en pausa en memoria se pierde al cerrar la app', async () => {
    onlineManager.setOnline(false)
    pintar()
    await act(async () => { void new MutationObserver(qc, { mutationFn: async () => 'ok' }).mutate() })
    expect(qc.getMutationCache().getAll()[0].state.isPaused).toBe(true)
    expect(screen.queryByText(TEXTO_ESPERA)).toBeNull()
  })

  it('suma lo que espera en cada cola del usuario, sin lo que quedó para revisar ni lo de otro usuario del mismo teléfono', () => {
    pintar()
    act(() => { ventas(1); consola(2); consola(5, 'otro') })
    expect(screen.getByText('3 acciones esperan señal. Se envían solas cuando vuelva la conexión.')).toBeTruthy()
  })

  it('con una sola lo dice en singular y es una región viva educada', () => {
    pintar()
    act(() => { ventas(1) })
    expect(screen.getByText('1 acción espera señal. Se envía sola cuando vuelva la conexión.')).toBeTruthy()
    expect(screen.getByTestId('aviso-acciones-en-espera').props.accessibilityLiveRegion).toBe('polite')
  })

  it('se muestra también donde el aviso de modo lectura se oculta (venta nueva)', () => {
    mockRuta = '/ventas/nueva'
    pintar()
    act(() => { ventas(2) })
    expect(screen.getByText(TEXTO_ESPERA)).toBeTruthy()
    expect(screen.queryByText(TEXTO)).toBeNull()
  })

  it('en la consola del chofer no repite lo que ya dice su propia píldora', () => {
    mockRuta = '/logistica/consola'
    pintar()
    act(() => { consola(2) })
    expect(screen.queryByText(TEXTO_ESPERA)).toBeNull()
  })

  it('con señal no dice que espera señal, y desaparece cuando sale todo', () => {
    mockConectado = true
    const { unmount } = pintar()
    act(() => { ventas(2) })
    expect(screen.queryByText(TEXTO_ESPERA)).toBeNull()
    unmount()
    mockConectado = false
    pintar()
    expect(screen.getByText(TEXTO_ESPERA)).toBeTruthy()
    act(() => { ventas(0) })
    expect(screen.queryByText(TEXTO_ESPERA)).toBeNull()
  })
})
