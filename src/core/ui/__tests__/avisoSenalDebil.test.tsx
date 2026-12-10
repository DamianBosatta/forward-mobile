import React from 'react'
import { Text } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { ponerSenalDebil } from '@/core/network/senalDebil'
import { ErrorDeConsulta } from '../estados/EstadoDeConsulta'
import { Esqueletos, FILAS_CARGANDO } from '../estados/Esqueletos'
import { TopBar, TwoPane } from '../fw'
import { OfflineBanner } from '../OfflineBanner'

let mockConectado = true
let mockRuta = '/inventario/stock'
jest.mock('@/core/utils/useNetworkStatus', () => ({ useNetworkStatus: () => ({ isConnected: mockConectado }) }))
jest.mock('expo-router', () => ({ usePathname: () => mockRuta }))

const TEXTO = 'Señal débil, mostrando lo último guardado'
const corte = () => Object.assign(new Error('Aborted'), { name: 'AbortError' })

let qc: QueryClient
const arbol = (hijo: React.ReactElement) => <QueryClientProvider client={qc}><OfflineBanner>{hijo}</OfflineBanner></QueryClientProvider>
const pintar = (hijo: React.ReactElement = <TopBar title="Stock" />) => render(arbol(hijo))
const debil = (valor: boolean) => act(async () => { ponerSenalDebil(valor) })

beforeEach(() => {
  jest.useFakeTimers()
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  mockConectado = true
  mockRuta = '/inventario/stock'
})
afterEach(() => {
  act(() => ponerSenalDebil(false))
  qc.clear()
  jest.useRealTimers()
})

describe('aviso de señal débil debajo de la barra', () => {
  it('aparece y se va con la señal, con Reintentar como botón aparte', async () => {
    pintar()
    expect(screen.queryByText(TEXTO)).toBeNull()
    await debil(true)
    expect(screen.getByText(TEXTO)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    await debil(false)
    expect(screen.queryByText(TEXTO)).toBeNull()
  })

  it('sin red manda el aviso de sin conexión: nunca los dos juntos', async () => {
    mockConectado = false
    pintar()
    await debil(true)
    expect(screen.queryByText(TEXTO)).toBeNull()
    expect(screen.getByText(/Sin conexión - Modo lectura/)).toBeTruthy()
  })

  it.each(['/logistica/consola', '/ventas/nueva'])('también sale en %s: su aviso propio solo cubre estar sin red', async (ruta) => {
    mockRuta = ruta
    pintar()
    await debil(true)
    expect(screen.getByText(TEXTO)).toBeTruthy()
  })

  it('con lista y detalle sale una sola vez', async () => {
    pintar(<><TopBar title="Ventas" /><TwoPane list={<Text>lista</Text>} detail={<TopBar title="Venta A00419" />} /></>)
    await debil(true)
    expect(screen.getAllByText(TEXTO)).toHaveLength(1)
  })

  it('no vuelve a montar la pantalla ni esconde lo guardado', async () => {
    const alMontar = jest.fn()
    function Pantalla() {
      React.useEffect(() => { alMontar() }, [])
      return <><TopBar title="Stock" /><Text>12 unidades</Text></>
    }
    pintar(<Pantalla />)
    await debil(true)
    await debil(false)
    expect(alMontar).toHaveBeenCalledTimes(1)
    expect(screen.getByText('12 unidades')).toBeTruthy()
  })
})

describe('Reintentar y recuperación', () => {
  function Consulta({ pedir }: { pedir: () => Promise<string> }) {
    const q = useQuery({ queryKey: ['stock'], queryFn: pedir })
    return <><TopBar title="Stock" /><Text>{q.data ?? 'nada'}</Text></>
  }

  it('Reintentar vuelve a pedir y no deja ametrallar', async () => {
    const pedir = jest.fn(() => new Promise<string>(() => {}))
    pintar(<Consulta pedir={pedir} />)
    await debil(true)
    const boton = screen.getByRole('button', { name: 'Reintentar' })
    await act(async () => { fireEvent.press(boton) })
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: /Reintentar/ })) })
    expect(pedir).toHaveBeenCalledTimes(2)
    await act(async () => { await jest.advanceTimersByTimeAsync(4_900) })
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: /Reintentar/ })) })
    expect(pedir).toHaveBeenCalledTimes(2)
    await act(async () => { await jest.advanceTimersByTimeAsync(200) })
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Reintentar' })) })
    expect(pedir).toHaveBeenCalledTimes(3)
  })

  it('al volver la señal pide de nuevo, una sola vez, lo que quedó sin respuesta', async () => {
    const pedir = jest.fn<Promise<string>, []>().mockRejectedValueOnce(corte()).mockResolvedValue('12 unidades')
    pintar(<Consulta pedir={pedir} />)
    await debil(true)
    expect(screen.getByText('nada')).toBeTruthy()
    await debil(false)
    await act(async () => { await jest.advanceTimersByTimeAsync(30_000) })
    expect(pedir).toHaveBeenCalledTimes(2)
    expect(screen.getByText('12 unidades')).toBeTruthy()
  })
})

describe('lo que ya venía en camino', () => {
  it('al volver la señal no se vuelve a pedir: llega solo', async () => {
    const pedir = jest.fn(() => new Promise<string>((r) => { setTimeout(() => r('12 unidades'), 500) }))
    function Pantalla() {
      const q = useQuery({ queryKey: ['stock'], queryFn: pedir })
      return <Text>{q.data ?? 'nada'}</Text>
    }
    const { rerender } = pintar(<Text>otra</Text>)
    await debil(true)
    rerender(arbol(<Pantalla />))
    await debil(false)
    await act(async () => { await jest.advanceTimersByTimeAsync(5_000) })
    expect(screen.getByText('12 unidades')).toBeTruthy()
    expect(pedir).toHaveBeenCalledTimes(1)
  })
})

describe('de punta a punta: la red no contesta y después vuelve', () => {
  function Stock() {
    const q = useQuery({ queryKey: ['stock'], queryFn: () => api.get<string>('/api/v1/Stock'), retry: 1 })
    return <><TopBar title="Stock" />{q.data ? <Text>{q.data}</Text> : <Esqueletos bloques={FILAS_CARGANDO} />}</>
  }
  const colgado = (_url: string, init: RequestInit) => new Promise((_r, rechazar) => {
    init.signal?.addEventListener('abort', () => rechazar(corte()))
  })
  const contesta = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ succeeded: true, data: '15 unidades' }) })
  const pasar = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms) })
  const red = (f: unknown) => { global.fetch = f as typeof fetch }

  it('con datos guardados: se ven enseguida, a los 4 s el aviso, y al volver la señal se actualizan solos', async () => {
    red(colgado)
    qc.setQueryData(['stock'], '12 unidades', { updatedAt: 1 })
    pintar(<Stock />)
    expect(screen.getByText('12 unidades')).toBeTruthy()
    await pasar(4_100)
    expect(screen.getByText(TEXTO)).toBeTruthy()
    expect(screen.getByText('12 unidades')).toBeTruthy()
    red(contesta)
    await pasar(10_000)
    expect(screen.queryByText(TEXTO)).toBeNull()
    expect(screen.getByText('15 unidades')).toBeTruthy()
  })

  it('sin nada guardado: a los 4 s lo dice y ofrece Reintentar, que trae el dato sin esperar el corte de 15 s', async () => {
    red(colgado)
    pintar(<Stock />)
    await pasar(4_100)
    expect(screen.getByText(/no hay nada guardado/)).toBeTruthy()
    red(contesta)
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Reintentar' })) })
    await pasar(100)
    expect(screen.getByText('15 unidades')).toBeTruthy()
  })
})

describe('pantalla sin nada guardado', () => {
  const NADA = /no hay nada guardado/

  it('el esqueleto dice que la señal está débil, sin dejar de anunciar "Cargando"', async () => {
    render(<Esqueletos bloques={FILAS_CARGANDO} />)
    expect(screen.queryByText(NADA)).toBeNull()
    await debil(true)
    expect(screen.getByText(NADA)).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: 'Cargando' })).toBeTruthy()
  })

  it('con señal débil, un pedido cortado por tiempo no se culpa al servidor; sin ella, igual que antes', async () => {
    render(<ErrorDeConsulta error={corte()} titulo="No pudimos cargar el stock" />)
    expect(screen.queryByText(/no hay señal/)).toBeNull()
    await debil(true)
    expect(screen.getByText(/no hay señal/)).toBeTruthy()
  })
})
