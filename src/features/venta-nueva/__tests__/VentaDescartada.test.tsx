import React from 'react'
import { Alert } from 'react-native'
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { guardarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { puedeIrA } from '@/core/borradores/salidaConTrabajo'
import { ListaBorradores } from '@/features/ventas/components/ListaBorradores'
import type { BorradorVenta } from '@/libs/api-client/ventas'
import { CLAVE_VENTA_EN_CURSO, VentaNuevaPantalla } from '../components/VentaNuevaPantalla'
import { leerCarritoSinBorrador } from '../hooks/useBorradorVenta'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { producto } from '../__testing__/producto'

// Un borrador descartado (desde la lista, desde otro lado o por la limpieza de 48 h) no vuelve como «venta en curso», y lo
// cargado en pantalla no se pierde con él (S4, S5 y S6).
jest.unmock('@/core/hooks/useCambiosSinGuardar')
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: () => jest.fn(),
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
}))
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: (...a: unknown[]) => mockReplace(...a) }),
}))
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn() }))
jest.mock('@/core/realtime/stockEnVivo', () => ({
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false },
}))
const mockPost = jest.fn()
const mockGet = jest.fn()
const mockPut = jest.fn()
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a) },
}))
const mockBoton = (label: string, onPress: () => void) => {
  const { Pressable: P, Text: T } = require('react-native')
  return <P accessibilityRole="button" onPress={onPress}><T>{label}</T></P>
}
jest.mock('../components/ElegirClienteVenta', () => ({
  ElegirClienteVenta: ({ onElegir }: { onElegir: (c: object) => void }) =>
    mockBoton('Elegir Tarantino', () => onElegir({ id: 'c1', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })),
}))
jest.mock('../components/CatalogoVenta', () => ({
  CatalogoVenta: ({ onVerVenta }: { onVerVenta: () => void }) => (
    <>
      {mockBoton('Añadir pala', () => require('../hooks/useCarritoVenta').useCarritoVenta.getState().agregar(require('../__testing__/producto').producto()))}
      {mockBoton('Ver venta', onVerVenta)}
    </>
  ),
}))
jest.setTimeout(30_000)

const TODOS = { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true, sabado: true, domingo: true }
const DESCARTADO = 'Este borrador fue descartado y ya no se puede usar. Empezá una venta nueva.'
const AVISO_ANTERIOR = 'El borrador anterior se descartó. Empezá una venta nueva.'
const AVISO_REEMPLAZO = 'El borrador anterior se cerró: se descartó o ya es una venta. Lo cargado se guardó en uno nuevo. Fijate en Ventas antes de confirmarlo.'
const OTRO_LADO = /se cambió desde otro lado/
const SIN_GUARDAR = /La venta se puede seguir armando, pero no se guarda sola/
const ESPERA = { timeout: 5000 }

interface EnServidor { version: number; items: { productoId: string; cantidad: number }[]; descartado?: boolean }
/** Los borradores como los tiene el servidor nuevo: a uno descartado se lo lee (`activo` en false), pero no se lo puede usar. */
let servidor: Record<string, EnServidor>
let nacidos: number
const clave = (url: string) => url.split('/')[4].toLowerCase()
const rechazar = () => Promise.reject(new ApiError(409, DESCARTADO, undefined, 'VentaBorradorDescartado'))
const detalleDe = (id: string) => ({
  venta: { id, clienteId: 'c7', version: servidor[id].version, estado: 1, tipoOperacion: 1, porcentajeDescuento: 0, metodoEntrega: 2, metodoEntregaNombre: 'RetiroEnLocal', fechaEntrega: null, cargoFleteAmount: 0, observaciones: '', activo: !servidor[id].descartado },
  detalles: servidor[id].items.map((i) => ({ id: `d-${i.productoId}`, productoNombre: 'Pala', precioUnitario: 2496, porcentajeDescuentoItem: 0, stockDisponible: 100, ...i })),
  bultos: [],
})
const responderPost = (url: string): Promise<unknown> => {
  if (url === '/api/v1/Ventas/borradores') {
    nacidos += 1
    servidor[`n${nacidos}`] = { version: 1, items: [] }
    return Promise.resolve({ ventaId: `n${nacidos}`, version: 1, message: 'Borrador creado.' })
  }
  if (url.endsWith('/descartar-borrador')) {
    servidor[clave(url)].descartado = true
    return Promise.resolve(true)
  }
  if (url.endsWith('/guardar-presupuesto')) {
    return servidor[clave(url)].descartado ? rechazar() : Promise.resolve({ ventaId: clave(url), version: 9, message: 'Presupuesto guardado.' })
  }
  return Promise.resolve(undefined)
}
const responderPut = (url: string, b: { version: number; items: EnServidor['items'] }): Promise<unknown> => {
  const v = servidor[clave(url)]
  if (v.descartado) return rechazar()
  if (b.version !== v.version) return Promise.reject(new ApiError(409, 'El registro cambió.'))
  servidor[clave(url)] = { version: v.version + 1, items: b.items.map(({ productoId, cantidad }) => ({ productoId, cantidad })) }
  return Promise.resolve({ ventaId: clave(url), version: v.version + 1, message: 'ok' })
}

const enLaLista = { id: 'B9', version: 4, clienteId: 'c7', clienteNombre: 'Abel', clienteDireccion: 'Tarantino 1898', depositoId: 'd', fechaModificacion: new Date().toISOString(), cantidadLineas: 1, totalAmount: 100, totalCurrency: 'ARS', tipoOperacion: 'Pedido' } as unknown as BorradorVenta

/** «Nueva venta» (montada, como en el menú lateral) y, si se pide, la lista de Borradores al lado. */
function pantalla(props: React.ComponentProps<typeof VentaNuevaPantalla> = {}, conLista = false) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <VentaNuevaPantalla {...props} />
      {conLista ? <ListaBorradores borradores={[enLaLista]} cargando={false} error={false} onSeguir={jest.fn()} /> : null}
    </QueryClientProvider>,
  )
}
const enCurso = (ventaId = 'b9', tipo = 'Pedido') => guardarBorrador(CLAVE_VENTA_EN_CURSO, { ventaId, tipo })
const puntero = () => leerBorrador<{ ventaId: string }>(CLAVE_VENTA_EN_CURSO)?.valor.ventaId
const tocar = (name: string | RegExp) => userEvent.press(screen.getByRole('button', { name }))
const pasa = (ms: number) => act(() => new Promise<void>((r) => { setTimeout(r, ms) }))
const creados = () => mockPost.mock.calls.filter(([u]) => u === '/api/v1/Ventas/borradores')
const guardadosEn = (id: string) => mockPut.mock.calls.filter(([u]) => u === `/api/v1/Ventas/${id}`)
const vacia = () => screen.findByRole('button', { name: 'Elegir Tarantino' }, ESPERA)
const retomada = () => screen.findByText('Paso 3 de 4', undefined, ESPERA)
async function sumarPala() {
  await tocar('Agregar productos')
  await tocar('Añadir pala')
}
/** El vendedor elige que sí en la confirmación que salga. */
const siempre = (boton: string) => jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botones) => { void botones?.find((x) => x.text === boton)?.onPress?.() })

beforeEach(() => {
  jest.clearAllMocks()
  storage.clearAll()
  nacidos = 0
  servidor = { b9: { version: 4, items: [{ productoId: 'p1', cantidad: 3 }] }, vacio: { version: 1, items: [] } }
  mockPost.mockReset().mockImplementation(responderPost)
  mockPut.mockReset().mockImplementation(responderPut)
  mockGet.mockReset().mockImplementation((url: string) => {
    const venta = /^\/api\/v1\/Ventas\/([^/]+)$/.exec(url)?.[1]
    if (venta && servidor[venta]) return Promise.resolve(detalleDe(venta))
    if (url.startsWith('/api/v1/socios-comerciales/c')) return Promise.resolve({ id: url.split('/').pop(), direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel' })
    if (url.startsWith('/api/v1/Productos/catalogo-stock')) return Promise.resolve({ items: [producto({ real: 100, disponible: 100 })], hasNextPage: false })
    return Promise.resolve(url.includes('dias-entrega') ? TODOS : url.includes('feriados') ? [] : undefined)
  })
  mockDims.mockReturnValue({ width: 360, height: 800, scale: 2, fontScale: 1 })
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: [], maxDescuentoPorcentaje: 10 } as never })
  useCarritoVenta.setState({ lineas: [] })
})
afterEach(() => jest.restoreAllMocks())

describe('descartar en la lista con «Nueva venta» montada con ese borrador (S4)', () => {
  it('la pantalla lo suelta y queda vacía; no lo guarda ni crea otro después, ni al desmontarse', async () => {
    enCurso()
    siempre('Descartar')
    const { unmount } = pantalla({ activa: false }, true)
    await retomada()
    await sumarPala() // queda un cambio sin guardar: el autoguardado saldría a los 800 ms
    await tocar('Descartar')
    expect(await vacia()).toBeTruthy()
    expect(screen.queryByText('Paso 3 de 4')).toBeNull()
    expect(useCarritoVenta.getState().lineas).toEqual([])
    expect(puntero()).toBeUndefined()
    await pasa(1200)
    unmount()
    await pasa(50)
    expect(mockPut).not.toHaveBeenCalled()
    expect(creados()).toHaveLength(0)
    expect(puntero()).toBeUndefined()
    expect(leerCarritoSinBorrador()).toBeNull()
  })

  it('un autoguardado que rebota mientras se está descartando no crea otro borrador', async () => {
    enCurso()
    siempre('Descartar')
    let responder = () => {}
    pantalla({ activa: false }, true)
    await retomada()
    await sumarPala()
    mockPost.mockImplementation((url: string) => {
      if (!url.endsWith('/descartar-borrador')) return responderPost(url)
      servidor.b9.descartado = true
      return new Promise((r) => { responder = () => r(true) })
    })
    await tocar('Descartar')
    await waitFor(() => expect(guardadosEn('b9')).toHaveLength(1), ESPERA)
    await pasa(50)
    expect(creados()).toHaveLength(0)
    await act(async () => responder())
    expect(await vacia()).toBeTruthy()
    expect(creados()).toHaveLength(0)
  })

  it('descartar otro borrador no toca la venta en pantalla', async () => {
    servidor.b5 = { version: 2, items: [{ productoId: 'p1', cantidad: 2 }] }
    enCurso('b5')
    siempre('Descartar')
    pantalla({ activa: false }, true)
    await retomada()
    await tocar('Descartar')
    await waitFor(() => expect(servidor.b9.descartado).toBe(true))
    await pasa(50)
    expect(screen.getByText('Paso 3 de 4')).toBeTruthy()
    expect(puntero()).toBe('b5')
  })
})

describe('retomar un borrador que ya se descartó (S5)', () => {
  it('el que quedó a medias, con productos: arranca vacía, olvida el puntero y lo avisa una sola vez', async () => {
    servidor.b9.descartado = true
    enCurso()
    const { unmount } = pantalla()
    expect(await vacia()).toBeTruthy()
    expect(screen.getByText(AVISO_ANTERIOR)).toBeTruthy()
    // Arriba, antes de elegir el cliente: al pie tapaba la lista y quedaba debajo del botón.
    const pintado = JSON.stringify(screen.toJSON())
    expect(pintado.indexOf(AVISO_ANTERIOR)).toBeLessThan(pintado.indexOf('Elegí el cliente para ver'))
    expect(useCarritoVenta.getState().lineas).toEqual([])
    expect(puntero()).toBeUndefined()
    // La venta vacía sirve: con el cliente elegido nace un borrador nuevo y el aviso ya no está.
    await tocar('Elegir Tarantino')
    await tocar(/^Continuar a productos/)
    await screen.findByText('Paso 2 de 4')
    await waitFor(() => expect(puntero()).toBe('n1'))
    expect(screen.queryByText(AVISO_ANTERIOR)).toBeNull()
    unmount()
    storage.clearAll()
    pantalla()
    expect(await vacia()).toBeTruthy()
    expect(screen.queryByText(AVISO_ANTERIOR)).toBeNull()
  })

  it('si no tenía productos no dice nada', async () => {
    servidor.vacio.descartado = true
    enCurso('vacio')
    pantalla()
    expect(await vacia()).toBeTruthy()
    expect(screen.queryByText(/se descartó|fue descartado/)).toBeNull()
    expect(puntero()).toBeUndefined()
  })

  it('el aviso no sigue ahí al volver a la pantalla más tarde', async () => {
    servidor.b9.descartado = true
    enCurso()
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const ver = (activa: boolean) => <QueryClientProvider client={qc}><VentaNuevaPantalla activa={activa} /></QueryClientProvider>
    const { rerender } = render(ver(true))
    expect(await screen.findByText(AVISO_ANTERIOR, undefined, ESPERA)).toBeTruthy()
    rerender(ver(false))
    rerender(ver(true))
    expect(await vacia()).toBeTruthy()
    expect(screen.queryByText(AVISO_ANTERIOR)).toBeNull()
  })

  it.each(['b9', 'vacio'])('abierto desde una lista vieja (%s): dice que se descartó y deja una venta vacía que sirve', async (ventaId) => {
    servidor[ventaId].descartado = true
    pantalla({ abrir: { modo: 'retomar', ventaId, tipo: 'Pedido' } })
    expect(await vacia()).toBeTruthy()
    expect(screen.getByText(DESCARTADO)).toBeTruthy()
    expect(puntero()).toBeUndefined()
    await tocar('Elegir Tarantino')
    await tocar(/^Continuar a productos/)
    await tocar('Añadir pala')
    await waitFor(() => expect(servidor.n1?.items).toEqual([{ productoId: 'p1', cantidad: 1 }]), ESPERA)
    expect(puntero()).toBe('n1')
    expect(guardadosEn(ventaId)).toHaveLength(0)
  })
})

describe('el borrador se descartó con la venta en pantalla (S6)', () => {
  it('lo cargado pasa a un borrador nuevo, el puntero va a ese y se sigue guardando, con un solo aviso', async () => {
    enCurso()
    pantalla()
    await retomada()
    servidor.b9.descartado = true
    await sumarPala()
    await waitFor(() => expect(servidor.n1?.items).toEqual([{ productoId: 'p1', cantidad: 4 }]), ESPERA)
    expect(creados()).toEqual([['/api/v1/Ventas/borradores', expect.objectContaining({ clienteId: 'c7', tipoOperacion: 'Pedido' })]])
    await waitFor(() => expect(puntero()).toBe('n1'))
    expect(await screen.findAllByText(AVISO_REEMPLAZO)).toHaveLength(1)
    await tocar('Añadir pala')
    await waitFor(() => expect(servidor.n1.items).toEqual([{ productoId: 'p1', cantidad: 5 }]), ESPERA)
    await pasa(1000)
    expect(creados()).toHaveLength(1)
    expect(guardadosEn('b9')).toHaveLength(1)
    expect(screen.queryByText(OTRO_LADO)).toBeNull()
    expect(screen.getByText('Borrador guardado')).toBeTruthy()
  })

  it('al guardar para después, el puntero queda en el borrador nuevo', async () => {
    enCurso()
    siempre('Guardar')
    pantalla()
    await retomada()
    servidor.b9.descartado = true
    await sumarPala()
    await act(async () => { await puedeIrA('/(tabs)/ventas') })
    await waitFor(() => expect(servidor.n1?.items).toEqual([{ productoId: 'p1', cantidad: 4 }]), ESPERA)
    await pasa(50)
    expect(puntero()).toBe('n1')
    expect(creados()).toHaveLength(1)
  })

  it('al confirmar un presupuesto, se guarda el presupuesto del borrador nuevo', async () => {
    enCurso('b9', 'Presupuesto')
    pantalla()
    await retomada()
    servidor.b9.descartado = true
    await tocar('Continuar a entrega')
    await userEvent.press(await screen.findByRole('button', { name: 'Confirmar venta' }))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/(tabs)/ventas/guardada', params: expect.objectContaining({ id: 'n1' }) })), ESPERA)
    expect(servidor.n1.items).toEqual([{ productoId: 'p1', cantidad: 3 }])
    expect(creados()).toEqual([['/api/v1/Ventas/borradores', expect.objectContaining({ clienteId: 'c7', tipoOperacion: 'Presupuesto' })]])
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/n1/guardar-presupuesto', expect.objectContaining({ ventaId: 'n1', version: 2 }))
    expect(mockPost.mock.calls.filter(([u]) => u === '/api/v1/Ventas')).toHaveLength(0)
  })

  it('si no se puede crear el nuevo, lo cargado sigue en pantalla y en el teléfono, con el error de siempre y sin insistir', async () => {
    enCurso()
    pantalla()
    await retomada()
    servidor.b9.descartado = true
    mockPost.mockImplementation((url: string) => (url === '/api/v1/Ventas/borradores' ? Promise.reject(new ApiError(500, 'Se cayó')) : responderPost(url)))
    await sumarPala()
    expect(await screen.findByText(SIN_GUARDAR, undefined, ESPERA)).toBeTruthy()
    await tocar('Añadir pala')
    await pasa(1200)
    expect(creados()).toHaveLength(1)
    expect(guardadosEn('b9')).toHaveLength(1)
    expect(useCarritoVenta.getState().lineas).toEqual([expect.objectContaining({ productoId: 'p1', cantidad: 5 })])
    expect(leerCarritoSinBorrador()?.valores.items).toEqual([expect.objectContaining({ productoId: 'p1', cantidad: 5 })])
    expect(puntero()).toBeUndefined()
    expect(screen.queryByText(AVISO_REEMPLAZO)).toBeNull()
  })

  it('si la venta se descarta mientras nace el nuevo, ese también se descarta', async () => {
    // Un id que ningún otro caso usó: el que ya se usó en esta sesión de la app no se borra solo.
    nacidos = 70
    enCurso()
    siempre('Descartar')
    pantalla()
    await retomada()
    servidor.b9.descartado = true
    let responder = () => {}
    mockPut.mockImplementation((url: string, b: never) => (clave(url) === 'n71'
      ? new Promise((r) => { responder = () => r(responderPut(url, b)) }) : responderPut(url, b)))
    await sumarPala()
    await waitFor(() => expect(guardadosEn('n71')).toHaveLength(1), ESPERA)
    await act(async () => { await puedeIrA('/(tabs)/ventas') })
    await act(async () => responder())
    await waitFor(() => expect(servidor.n71.descartado).toBe(true), ESPERA)
    expect(await vacia()).toBeTruthy()
    expect(puntero()).toBeUndefined()
  })

  it('un 409 de versión sigue como siempre: avisa que se cambió desde otro lado y no crea otro', async () => {
    enCurso()
    pantalla()
    await retomada()
    servidor.b9.version = 8
    await sumarPala()
    expect(await screen.findByText(OTRO_LADO, undefined, ESPERA)).toBeTruthy()
    expect(creados()).toHaveLength(0)
    expect(puntero()).toBe('b9')
  })
})
