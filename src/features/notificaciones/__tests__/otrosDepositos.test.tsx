/**
 * S24 y S19: la campanita dice cuántos avisos sin leer hay en otros depósitos y deja pasarse; el número y la lista
 * siguen al depósito elegido. Cliente HTTP real; solo `fetch` es falso y contesta según el depósito que viaja.
 */
import React from 'react'
import { Text, View } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { ENCABEZADO_DEPOSITO_SESION } from '@/core/api/depositoSesion'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { elegirDepositoDeSesion, limpiarDepositoDeSesion, useCambiarDepositoDeSesion } from '@/features/deposito-sesion'
import { BandejaAvisos } from '../BandejaAvisos'
import { PanelAvisos } from '../PanelAvisos'
import { useAvisosNoLeidos } from '../noLeidos'

jest.mock('@/core/query/persistConfig', () => ({ mmkvPersister: { removeClient: jest.fn() } }))
jest.mock('@/core/avisos/avisar', () => ({ avisar: jest.fn() }))
jest.mock('expo-updates', () => ({ isEnabled: false, reloadAsync: jest.fn() }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('expo-router/react-navigation', () => ({ useNavigation: () => ({ dispatch: jest.fn() }), DrawerActions: { openDrawer: jest.fn() } }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false }) }))

const CENTRAL = '11111111-1111-4111-8111-111111111111'
const CHAVES = '22222222-2222-4222-8222-222222222222'
const NORTE = '33333333-3333-4333-8333-333333333333'
const aviso = (id: string) => ({ id, tipo: 'VentaAutorizada', titulo: `Aviso ${id}`, mensaje: 'x', severidad: 'Info', presentacion: 'Toast', leida: false, fechaCreacion: '2026-10-16T12:05:00Z' })
const OTROS = [{ depositoId: CHAVES, depositoNombre: 'Chaves', noLeidas: 3 }, { depositoId: NORTE, depositoNombre: 'Norte', noLeidas: 1 }]

const mockFetch = jest.fn()
const responder = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) })
let avisos: Record<string, ReturnType<typeof aviso>[]>
let conCampo: boolean
/** Si está puesto, la bandeja de Central no contesta hasta llamarlo. */
let demora: Promise<void> | null

const bandeja = (dep: string) => {
  const items = avisos[dep] ?? []
  const body = { items, noLeidas: items.filter((a) => !a.leida).length, hayMas: false }
  return conCampo ? { ...body, otrosDepositos: dep === CENTRAL ? OTROS : [] } : body
}

beforeEach(() => {
  limpiarDepositoDeSesion()
  useAuthStore.setState({
    isAuthenticated: true,
    user: { id: 'u1', username: 'ana', roles: [], depositoId: CENTRAL, permissions: [{ module: 'CAP_VER_TODOS_LOS_DEPOSITOS', canRead: true }] },
  } as never)
  elegirDepositoDeSesion('u1', CENTRAL)
  avisos = { [CENTRAL]: [], [CHAVES]: [aviso('ch1'), aviso('ch2'), aviso('ch3')] }
  conCampo = true
  demora = null
  mockFetch.mockReset().mockImplementation((url: string, init: RequestInit) => {
    const dep = new Headers(init.headers).get(ENCABEZADO_DEPOSITO_SESION) ?? ''
    const cuerpo = init.body ? (JSON.parse(String(init.body)) as { ids?: string[] }) : {}
    const tocado = (id: string) => !cuerpo.ids || cuerpo.ids.includes(id)
    if (url.endsWith('/marcar-leidas')) {
      avisos[dep] = (avisos[dep] ?? []).map((a) => (tocado(a.id) ? { ...a, leida: true } : a))
      return responder(1)
    }
    if (url.endsWith('/descartar')) {
      avisos[dep] = (avisos[dep] ?? []).filter((a) => !tocado(a.id))
      return responder(null)
    }
    const respuesta = bandeja(dep)
    return demora && dep === CENTRAL ? demora.then(() => responder(respuesta)) : responder(respuesta)
  })
  global.fetch = mockFetch as unknown as typeof fetch
})

const conCliente = (hijo: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{hijo}</QueryClientProvider>,
)

describe.each(['light', 'dark'] as const)('avisos de otros depósitos (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it.each([['campanita', BandejaAvisos], ['panel de tablet', PanelAvisos]] as const)('%s: con la lista vacía lo dice y deja pasarse', async (_nombre, Pantalla) => {
    conCliente(<Pantalla />)

    expect(await screen.findByText('Hay 3 avisos en Chaves')).toBeTruthy()
    expect(screen.getByText('Hay 1 aviso en Norte')).toBeTruthy()

    fireEvent.press(screen.getByRole('button', { name: 'Ir a Chaves' }))

    expect(await screen.findByText('Aviso ch1')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText(/^Hay \d/)).toBeNull())
  })
})

describe('avisos de otros depósitos: casos límite', () => {
  it('con avisos en la lista también se dice, abajo', async () => {
    avisos[CENTRAL] = [aviso('ce1')]
    conCliente(<BandejaAvisos />)
    await screen.findByText('Aviso ce1')
    expect(screen.getByText('Hay 3 avisos en Chaves')).toBeTruthy()
  })

  it('un servidor sin el campo se ve como antes', async () => {
    conCampo = false
    conCliente(<BandejaAvisos />)
    expect(await screen.findByText('No tenés avisos.')).toBeTruthy()
    expect(screen.queryByText(/^Hay \d/)).toBeNull()
    expect(screen.queryByRole('button', { name: /^Ir a / })).toBeNull()
  })
})

function Campana() {
  const n = useAvisosNoLeidos()
  const cambiar = useCambiarDepositoDeSesion()
  return (
    <View>
      <Text>{`campana: ${n}`}</Text>
      <Text onPress={() => cambiar(CHAVES)}>a Chaves</Text>
    </View>
  )
}

describe('S19: el número sigue al depósito elegido', () => {
  beforeEach(() => conTema('light'))

  it('una respuesta atrasada del depósito anterior no gana', async () => {
    avisos[CENTRAL] = [aviso('ce1')]
    let soltar = () => {}
    demora = new Promise<void>((r) => { soltar = r })
    conCliente(<Campana />)
    await waitFor(() => expect(mockFetch).toHaveBeenCalled())

    fireEvent.press(screen.getByText('a Chaves'))
    await act(async () => { soltar(); await new Promise((r) => setTimeout(r, 100)) })

    await waitFor(() => expect(screen.getByText('campana: 3')).toBeTruthy())
  })

  it('marcar uno, marcar todas y descartar todas dejan el número y la lista iguales', async () => {
    conCliente(<View><Campana /><BandejaAvisos /></View>)
    await screen.findByText('campana: 0')
    fireEvent.press(screen.getByText('a Chaves'))
    await screen.findByText('campana: 3')
    expect(await screen.findByText('3 sin leer')).toBeTruthy()

    fireEvent.press(screen.getByText('Aviso ch1'))
    await screen.findByText('campana: 2')
    expect(screen.getByText('2 sin leer')).toBeTruthy()

    fireEvent.press(screen.getByRole('button', { name: 'Marcar todas como leídas' }))
    await screen.findByText('campana: 0')
    expect(screen.getByText('Todo leído')).toBeTruthy()

    avisos[CHAVES] = [aviso('ch9')]
    fireEvent.press(screen.getByRole('button', { name: 'Descartar todas' }))
    act(() => jest.requireMock('@/core/avisos/avisar').avisar.mock.calls[0][2][1].onPress())
    await waitFor(() => expect(screen.queryByText('Aviso ch9')).toBeNull())
    await screen.findByText('campana: 0')
    expect(screen.getByText('No tenés avisos.')).toBeTruthy()
  })
})
