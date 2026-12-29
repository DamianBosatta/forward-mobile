import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { ApiError } from '@/core/api/client'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { encolarAccion, encolarDeshacerLlegada, encolarLlegada, leerCola, quitarDeCola } from '../cola'
import { HojaDeRutaVista } from '../consola/HojaDeRutaVista'
import { idDeItem, resumenRuta } from '../consola/hojaDeRuta'
import { paradasProveedorDe, type ParadaProveedor } from '../consola/paradaProveedor'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: jest.fn(), post: (url: string, body?: unknown) => mockPost(url, body) },
}))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
let mockAncho = 390
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockAncho, height: 800, scale: 2, fontScale: 1 }),
}))

const entrega = (id: string, orden: number, direccion: string) => ({
  id, ventaId: `v-${id}`, telefono: '', cantidadBultos: 1, latitud: 0, longitud: 0, estado: 1, montoTotal: 1000, clienteNombre: `Cliente ${id}`, direccion, orden,
})
const cobro = (orden: number): ParadaCobro => ({
  id: 'pc1', clienteId: 'c1', clienteNombre: 'Kiosco La Esquina', direccion: 'Belgrano 402', orden, estado: 1, montoAcordado: 48300, deudaCliente: 48300, advertenciaVentana: 0,
}) as ParadaCobro
const proveedor = (o: Partial<ParadaProveedor>): ParadaProveedor => ({
  id: 'pp1', proveedorId: 'pr1', proveedorNombre: 'Fragancias del Sur S.A.', direccion: 'Parque Industrial · Lote 14', orden: 2, tarea: 1, tareaTexto: 'Retirar',
  estado: 1, advertenciaVentana: 0, ...o,
}) as ParadaProveedor

const RETIRAR = proveedor({ textoTarea: '4 cajas de esencias' })
const PAGAR = proveedor({ id: 'pp2', proveedorNombre: 'Envases Franco', direccion: 'Ruta 9 km 31', orden: 4, tarea: 2, tareaTexto: 'Pagar', montoRecordatorio: 126000 })

function pintar(proveedores: ParadaProveedor[], extra: { puedeReportar?: boolean; entregas?: ReturnType<typeof entrega>[]; cobros?: ParadaCobro[] } = {}) {
  const entregas = (extra.entregas ?? [entrega('p1', 1, 'Av. Mitre 1520')]) as never[]
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <HojaDeRutaVista
        resumen={resumenRuta(entregas, extra.cobros ?? [], undefined, proveedores)}
        soloLectura={false}
        puedeReportar={extra.puedeReportar ?? true}
        onLlegue={jest.fn()} onComoLlegar={jest.fn()} onLlamar={jest.fn()} puedeLlamar={() => false} onNota={jest.fn()}
        notaCargando={false}
        hojaDeRutaId="h1"
        paradasCobro={extra.cobros}
        pie={<></>}
      />
    </QueryClientProvider>,
  )
}

describe('resumenRuta con paradas de proveedor', () => {
  it('mezcla entregas, cobros y proveedores en el orden de la ruta, con el número de la oficina', () => {
    const r = resumenRuta([entrega('A', 1, 'a'), entrega('B', 3, 'b')] as never[], [cobro(5)], undefined, [RETIRAR, PAGAR])
    expect(r.mixto).toBe(true)
    expect(r.proxima?.numero).toBe(1)
    expect(r.despues.map((i) => [idDeItem(i), i.numero])).toEqual([['pp1', 2], ['B', 3], ['pp2', 4], ['pc1', 5]])
    expect(r.totalParadas).toBe(5)
    // `total` still counts deliveries only: they are the ones that block closing the trip.
    expect(r.total).toBe(2)
  })

  it('un viaje solo con proveedores arranca por la primera parada y no dice "sin paradas"', () => {
    const r = resumenRuta([], [], undefined, [RETIRAR, PAGAR])
    expect(r.proximaProveedor).toMatchObject({ numero: 2, proveedor: { id: 'pp1' } })
    expect(r.despues.map(idDeItem)).toEqual(['pp2'])
  })

  it('una parada hecha pasa a "Hechas" y la próxima es la siguiente pendiente', () => {
    const r = resumenRuta([], [], undefined, [proveedor({ estado: 2 }), PAGAR])
    expect(r.proximaProveedor?.proveedor.id).toBe('pp2')
    expect(r.reportadas.map(idDeItem)).toEqual(['pp1'])
  })

  it('una hoja vieja, sin el campo, no trae paradas de proveedor', () => {
    expect(paradasProveedorDe({ detalles: [] })).toBeUndefined()
    expect(paradasProveedorDe({ paradasProveedor: [PAGAR, RETIRAR] })?.map((p) => p.id)).toEqual(['pp1', 'pp2'])
  })
})

describe.each(TEMAS)('paradas de proveedor en la consola (%s)', (tema) => {
  beforeEach(() => { conTema(tema); mockPost.mockReset(); mockAncho = 390 })

  it.each([390, 820])('muestra las paradas de proveedor mezcladas con las de cliente (%i pt)', (ancho) => {
    mockAncho = ancho
    pintar([RETIRAR, PAGAR], { entregas: [entrega('p1', 1, 'Av. Mitre 1520'), entrega('p3', 3, 'San Martín 88')], cobros: [cobro(5)] })
    expect(screen.getByLabelText('Parada 2 de proveedor: Fragancias del Sur S.A., Retirar mercadería')).toBeTruthy()
    expect(screen.getByLabelText('Parada 4 de proveedor: Envases Franco, Pagar')).toBeTruthy()
    expect(screen.getByLabelText('Parada 5 de solo cobro: Belgrano 402')).toBeTruthy()
    expect(screen.getByText(/4 cajas de esencias/)).toBeTruthy()
  })

  it('"Pagar" muestra el monto escrito como recordatorio y no registra ningún pago', () => {
    pintar([PAGAR], { entregas: [entrega('p1', 1, 'Av. Mitre 1520')] })
    expect(screen.getByText(/126\.000/)).toBeTruthy()
    expect(screen.getByText(/Recordatorio/)).toBeTruthy()
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('"Hecha" llama al servidor una sola vez aunque se toque dos veces seguidas', async () => {
    let resolver: (v: unknown) => void = () => {}
    mockPost.mockReturnValue(new Promise((r) => { resolver = r }))
    pintar([RETIRAR])
    const boton = screen.getByLabelText('Marcar como hecha: Retirar mercadería en Fragancias del Sur S.A.')
    fireEvent.press(boton)
    fireEvent.press(boton)
    await act(async () => { resolver({}) })
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Logistica/hojas-ruta/h1/paradas-proveedor/pp1/hecha', { claveIdempotencia: 'proveedor-hecha:pp1' })
  })

  it('muestra el error del servidor y deja volver a intentar con la misma clave', async () => {
    mockPost.mockRejectedValueOnce(new ApiError(403, 'Solo el chofer del viaje puede marcar la parada.', [], 'SinPermiso' as never))
    pintar([RETIRAR])
    fireEvent.press(screen.getByLabelText('Marcar como hecha: Retirar mercadería en Fragancias del Sur S.A.'))
    expect(await screen.findByText('Solo el chofer del viaje puede marcar la parada.')).toBeTruthy()
    mockPost.mockResolvedValueOnce({})
    fireEvent.press(screen.getByLabelText('Marcar como hecha: Retirar mercadería en Fragancias del Sur S.A.'))
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(2))
    expect(mockPost.mock.calls[1][1]).toEqual(mockPost.mock.calls[0][1])
  })

  describe('con algo de esa parada esperando en la cola', () => {
    const HOJA = '/api/v1/Logistica/hojas-ruta/h1'
    const visita = { hojaDeRutaId: 'h1', paradaIds: ['pp1'], clienteNombre: 'Fragancias del Sur S.A.' }
    const hecha = () => fireEvent.press(screen.getByLabelText('Marcar como hecha: Retirar mercadería en Fragancias del Sur S.A.'))
    const urls = () => mockPost.mock.calls.map(([u]) => (u as string).replace(HOJA, ''))
    beforeEach(() => {
      useAuthStore.setState({ user: { id: 'u1' } } as never)
      for (const a of leerCola('u1')) quitarDeCola('u1', a.clave)
    })
    afterEach(() => useAuthStore.setState({ user: null } as never))

    it('el "Deshacer" de la llegada sale antes que "Hecha"', async () => {
      mockPost.mockResolvedValue([])
      encolarDeshacerLlegada('u1', visita)
      pintar([RETIRAR])
      hecha()
      await waitFor(() => expect(urls()).toEqual(['/llegadas/deshacer', '/paradas-proveedor/pp1/hecha']))
      expect(leerCola('u1')).toEqual([])
    })

    it('si el "Deshacer" no puede salir, "Hecha" no se manda, lo dice y se puede volver a tocar', async () => {
      mockPost.mockRejectedValueOnce(new TypeError('Network request failed')).mockResolvedValue([])
      encolarDeshacerLlegada('u1', visita)
      pintar([RETIRAR])
      hecha()
      expect(await screen.findByText(/Falta enviar el "Deshacer"/)).toBeTruthy()
      expect(urls()).toEqual(['/llegadas/deshacer'])
      hecha()
      await waitFor(() => expect(urls().slice(1)).toEqual(['/llegadas/deshacer', '/paradas-proveedor/pp1/hecha']))
    })

    it.each([
      ['un "Deshacer" en el que falla el servidor', () => encolarDeshacerLlegada('u1', visita), new ApiError(500, 'x', [])],
      ['una llegada que no sale (el servidor la acepta tarde)', () => encolarLlegada('u1', visita), new TypeError('Network request failed')],
    ])('%s no retiene "Hecha" y sigue esperando', async (_caso, encolar, falla) => {
      mockPost.mockImplementation((u: string) => (u.includes('/llegadas') ? Promise.reject(falla) : Promise.resolve({})))
      encolar()
      pintar([RETIRAR])
      hecha()
      await waitFor(() => expect(urls().at(-1)).toBe('/paradas-proveedor/pp1/hecha'))
      expect(leerCola('u1')).toHaveLength(1)
    })

    it('la entrega de otra parada en la que falla el servidor no retiene "Hecha", aunque el "Deshacer" espere detrás', async () => {
      mockPost.mockImplementation((u: string) => (u.includes('/entregar') ? Promise.reject(new ApiError(500, 'x', [])) : Promise.resolve([])))
      encolarAccion('u1', {
        clave: 'k9', hojaDeRutaId: 'h1', paradaId: 'p9', clienteNombre: 'A', tipo: 'entrega', cuerpo: { claveIdempotencia: 'k9' } as never, cobrado: 0, conDevolucion: false,
      }, 1)
      encolarDeshacerLlegada('u1', visita, 2)
      pintar([RETIRAR])
      hecha()
      await waitFor(() => expect(urls().at(-1)).toBe('/paradas-proveedor/pp1/hecha'))
      expect(leerCola('u1')).toHaveLength(2)
    })
  })

  it('sin poder reportar (solo lectura) no hay botón "Hecha"', () => {
    pintar([RETIRAR], { puedeReportar: false })
    expect(screen.queryByLabelText(/Marcar como hecha/)).toBeNull()
  })

  it('una parada ya hecha muestra el chip "Hecha" y ningún botón', () => {
    pintar([proveedor({ estado: 2 })])
    expect(screen.getByText('Hecha')).toBeTruthy()
    expect(screen.queryByLabelText(/Marcar como hecha/)).toBeNull()
  })
})
