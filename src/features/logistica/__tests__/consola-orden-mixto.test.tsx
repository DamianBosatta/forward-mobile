import React from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import { storage } from '@/core/utils/storage'
import { leerCola, quitarDeCola } from '../cola'
import { HojaDeRutaVista } from '../consola/HojaDeRutaVista'
import { resumenRuta } from '../consola/hojaDeRuta'

const mockGet = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: jest.fn() },
}))
let mockAncho = 390
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockAncho, height: mockAncho > 600 ? 700 : 800, scale: 2, fontScale: 1 }),
}))

const USUARIO = 'u1'
const entrega = (id: string, orden: number, direccion: string, estado = 1) => ({
  id, ventaId: `v-${id}`, telefono: '', cantidadBultos: 1, latitud: 0, longitud: 0, estado, montoTotal: 1000, clienteNombre: `Cliente ${id}`, direccion, orden,
})
const cobro = (id: string, orden: number, direccion: string, estado = 1): ParadaCobro => ({
  id, clienteId: 'c1', clienteNombre: `Deudor ${id}`, direccion, orden, estado, montoAcordado: 85000, deudaCliente: 120000, advertenciaVentana: 0,
})

function pintar(entregas: ReturnType<typeof entrega>[], cobros: ParadaCobro[], extra: { onComoLlegarCobro?: jest.Mock } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <HojaDeRutaVista
        resumen={resumenRuta(entregas as never[], cobros)}
        soloLectura={false}
        puedeReportar
        onLlegue={jest.fn()} onComoLlegar={jest.fn()} onComoLlegarCobro={extra.onComoLlegarCobro} onLlamar={jest.fn()} puedeLlamar={() => false} onNota={jest.fn()}
        notaCargando={false}
        hojaDeRutaId="h1"
        paradasCobro={cobros}
        pie={<></>}
      />
    </QueryClientProvider>,
  )
}

/** Las filas numeradas en el orden en que aparecen en pantalla. */
const filas = () => screen.getAllByText(/^\d+ · /).map((n) => n.props.children as string)

beforeEach(() => {
  mockAncho = 390
  useAuthStore.setState({ user: { id: USUARIO } } as never)
  mockGet.mockReset()
  mockGet.mockImplementation((url: string) => (url.endsWith('/medios-cobro') ? Promise.resolve([{ id: 'm-ef', nombre: 'Efectivo', tipo: 'Efectivo' }]) : Promise.reject(new Error(`sin respuesta: ${url}`))))
  for (const a of leerCola(USUARIO)) quitarDeCola(USUARIO, a.clave)
  storage.remove(`consola-claves:${USUARIO}`)
  act(() => onlineManager.setOnline(true))
})

describe.each(TEMAS)('consola del chofer con entregas y cobros en un solo orden (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  describe.each([390, 1024])('ancho %i', (ancho) => {
    beforeEach(() => { mockAncho = ancho })

    it('una sola lista en el orden real: la entrega, el cobro en el medio y la otra entrega, con el número de la oficina', () => {
      pintar([entrega('A', 1, 'Calle A 1'), entrega('B', 3, 'Calle B 3')], [cobro('X', 2, 'Av. Cobro 2')])
      // La próxima es la 1; después, el cobro con el 2 y la entrega con el 3.
      expect(screen.getByText('Parada 1 de 3')).toBeTruthy()
      expect(filas()).toEqual(['2 · Av. Cobro 2', '3 · Calle B 3'])
      expect(screen.getByLabelText('Parada 2 de solo cobro: Av. Cobro 2')).toBeTruthy()
      expect(screen.getByLabelText('Parada 3: Calle B 3')).toBeTruthy()
      // El cobro conserva su aspecto y su acción; no hay una sección aparte.
      expect(screen.getByText('Solo cobro')).toBeTruthy()
      expect(screen.getByLabelText('Cobrar en Av. Cobro 2')).toBeTruthy()
      expect(screen.queryByText(/^Solo cobro \(/)).toBeNull()
    })

    it('la próxima parada es el cobro cuando le toca: se ve primero, con Cobrar, y "Ir" lleva a su dirección', async () => {
      const comoLlegar = jest.fn()
      pintar([entrega('A', 1, 'Calle A 1', 2), entrega('B', 3, 'Calle B 3')], [cobro('X', 2, 'Av. Cobro 2')], { onComoLlegarCobro: comoLlegar })
      expect(screen.queryByText('Parada 1 de 3')).toBeNull()
      expect(screen.getByLabelText('Cobrar en Av. Cobro 2')).toBeTruthy()
      expect(screen.queryByLabelText('¡Llegué!')).toBeNull()
      // Después de la próxima queda la entrega 3 y entre las hechas la 1.
      expect(screen.getByLabelText('Parada 3: Calle B 3')).toBeTruthy()
      await userEvent.press(screen.getByLabelText('Cómo llegar'))
      expect(comoLlegar).toHaveBeenCalledWith(expect.objectContaining({ id: 'X' }))
    })

    it('cobrar abre la pantalla de la parada con el número mezclado', async () => {
      pintar([entrega('A', 1, 'Calle A 1'), entrega('B', 3, 'Calle B 3')], [cobro('X', 2, 'Av. Cobro 2')])
      await userEvent.press(screen.getByLabelText('Cobrar en Av. Cobro 2'))
      expect(await screen.findByText('Parada 2 de 3 · Solo cobro')).toBeTruthy()
    })

    it('un cobro ya hecho va entre las Hechas con su número', () => {
      pintar([entrega('A', 1, 'Calle A 1'), entrega('B', 3, 'Calle B 3')], [cobro('X', 2, 'Av. Cobro 2', 2)])
      expect(screen.getByText('Hechas (1)')).toBeTruthy()
      expect(screen.getByText('Cobrada')).toBeTruthy()
      expect(filas()).toEqual(['3 · Calle B 3', '2 · Av. Cobro 2'])
    })

    it('con todo hecho la ruta está completa', () => {
      pintar([entrega('A', 1, 'Calle A 1', 2)], [cobro('X', 2, 'Av. Cobro 2', 3)])
      expect(screen.getByText('Ruta completa.')).toBeTruthy()
    })
  })

  describe('backend de producción de hoy (números que chocan)', () => {
    it('se ve como siempre: las entregas primero y los cobros al final, en su sección', () => {
      // La entrega 1 y el cobro 1 chocan: es la numeración vieja.
      pintar([entrega('A', 1, 'Calle A 1'), entrega('B', 2, 'Calle B 2')], [cobro('X', 1, 'Av. Cobro 2')])
      expect(screen.getByText('Parada 1 de 2')).toBeTruthy()
      expect(filas()).toEqual(['2 · Calle B 2', '3 · Av. Cobro 2'])
      expect(screen.getByText('Solo cobro (1)')).toBeTruthy()
      expect(screen.getByLabelText('Parada 3 de solo cobro: Av. Cobro 2')).toBeTruthy()
    })

    it('sin entregas pendientes sigue el aviso "Entregas completas." con los cobros por hacer', () => {
      pintar([entrega('A', 1, 'Calle A 1', 2)], [cobro('X', 1, 'Av. Cobro 2')])
      expect(screen.getByText('Entregas completas.')).toBeTruthy()
      expect(screen.getByText(/Te quedan 1 parada de solo cobro\./)).toBeTruthy()
    })
  })
})
