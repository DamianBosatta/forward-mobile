import React from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import { horaDe } from '@/features/ventas/lib/agruparPorDia'
import { storage } from '@/core/utils/storage'
import { leerCola, quitarDeCola } from '../cola'
import { HojaDeRutaVista } from '../consola/HojaDeRutaVista'
import { LlegueParada } from '../consola/LlegueParada'
import { ReportarParada } from '../consola/ReportarParada'
import { resumenRuta, type OrdenLocal } from '../consola/hojaDeRuta'

jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [{ granted: false, canAskAgain: true }, jest.fn()] }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: () => jest.fn(),
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
}))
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
const PASO = new Date(2026, 11, 9, 15, 30).getTime()
const HORA = horaDe(new Date(PASO).toISOString())
const ordenCon = (pospuestas: Record<string, number>, irAhora: string | null = null): OrdenLocal => ({ pospuestas, irAhora })

interface Extra { orden?: OrdenLocal; soloLectura?: boolean; onIrAhora?: jest.Mock; onPosponerCobro?: jest.Mock; puedeReportar?: boolean }
function pintar(entregas: ReturnType<typeof entrega>[], cobros: ParadaCobro[] = [], extra: Extra = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <HojaDeRutaVista
        resumen={resumenRuta(entregas as never[], cobros, extra.orden)}
        soloLectura={extra.soloLectura ?? false}
        puedeReportar={extra.puedeReportar ?? true}
        onLlegue={jest.fn()} onComoLlegar={jest.fn()} onComoLlegarCobro={jest.fn()} onLlamar={jest.fn()} puedeLlamar={() => false} onNota={jest.fn()}
        onIrAhora={extra.onIrAhora} onPosponerCobro={extra.onPosponerCobro}
        notaCargando={false}
        hojaDeRutaId="h1"
        paradasCobro={cobros}
        pie={<></>}
      />
    </QueryClientProvider>,
  )
}

const parada = { id: 'p1', ventaId: 'v', clienteNombre: 'Almacén Don Pepe', direccion: 'Av. Rivadavia 7420', telefono: '', cantidadBultos: 1, latitud: 0, longitud: 0, estado: 1, montoTotal: 1000 }

beforeEach(() => {
  mockAncho = 390
  useAuthStore.setState({ user: { id: USUARIO } } as never)
  mockGet.mockReset()
  mockGet.mockImplementation((url: string) => (url.endsWith('/medios-cobro') ? Promise.resolve([{ id: 'm-ef', nombre: 'Efectivo', tipo: 'Efectivo' }]) : Promise.reject(new Error(`sin respuesta: ${url}`))))
  for (const a of leerCola(USUARIO)) quitarDeCola(USUARIO, a.clave)
  storage.remove(`consola-claves:${USUARIO}`)
  act(() => onlineManager.setOnline(true))
})

describe.each(TEMAS)('"Volver más tarde" en la consola del chofer (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  describe.each([390, 1024])('ancho %i', (ancho) => {
    beforeEach(() => { mockAncho = ancho })

    it('la pospuesta sale de la secuencia, va al grupo "Para volver más tarde (1)" con su número y "Pasaste HH:mm"', () => {
      pintar([entrega('A', 1, 'Calle A 1'), entrega('B', 2, 'Calle B 2'), entrega('C', 3, 'Calle C 3')], [], { orden: ordenCon({ A: PASO }) })
      expect(screen.getByText('Parada 2 de 3')).toBeTruthy()
      expect(screen.getByText('Después (1)')).toBeTruthy()
      expect(screen.getByText('Para volver más tarde (1)')).toBeTruthy()
      // Conserva el número 1 y dice a qué hora se la dejó.
      expect(screen.getByText('1 · Calle A 1')).toBeTruthy()
      expect(screen.getByText(`Pasaste ${HORA}`)).toBeTruthy()
      // El grupo va después de "Después".
      const textos = screen.getAllByText(/^(Después|Para volver más tarde) \(/).map((n) => n.props.children.join?.('') ?? n.props.children)
      expect(textos[0]).toMatch(/^Después/)
      expect(textos[1]).toMatch(/^Para volver/)
    })

    it('"Ir ahora" la pide como próxima parada', async () => {
      const onIrAhora = jest.fn()
      pintar([entrega('A', 1, 'Calle A 1'), entrega('B', 2, 'Calle B 2')], [], { orden: ordenCon({ A: PASO }), onIrAhora })
      await userEvent.press(screen.getByLabelText('Ir ahora a la parada 1: Calle A 1'))
      expect(onIrAhora).toHaveBeenCalledWith('A')
    })

    it('sin otra pendiente, la pospuesta es la próxima y la ruta no dice "Ruta completa"', () => {
      pintar([entrega('A', 1, 'Calle A 1'), entrega('B', 2, 'Calle B 2', 2)], [], { orden: ordenCon({ A: PASO }) })
      expect(screen.queryByText(/Ruta completa/)).toBeNull()
      expect(screen.getByText('Parada 1 de 2')).toBeTruthy()
      expect(screen.queryByText('Para volver más tarde (1)')).toBeNull()
    })

    it('si el servidor ya la da por hecha deja de contar como pospuesta', () => {
      pintar([entrega('A', 1, 'Calle A 1', 2), entrega('B', 2, 'Calle B 2')], [], { orden: ordenCon({ A: PASO }) })
      expect(screen.queryByText('Para volver más tarde (1)')).toBeNull()
      expect(screen.queryByText(/Pasaste/)).toBeNull()
    })

    it('en solo lectura no hay "Ir ahora"', () => {
      pintar([entrega('A', 1, 'Calle A 1'), entrega('B', 2, 'Calle B 2')], [], { orden: ordenCon({ A: PASO }), soloLectura: true, puedeReportar: false, onIrAhora: jest.fn() })
      expect(screen.getByText('Para volver más tarde (1)')).toBeTruthy()
      expect(screen.queryByText('Ir ahora')).toBeNull()
    })

    it('un cobro pospuesto entra al grupo con su número y "Ir ahora"', async () => {
      const onIrAhora = jest.fn()
      pintar([entrega('A', 1, 'Calle A 1'), entrega('B', 3, 'Calle B 3')], [cobro('X', 2, 'Av. Cobro 2')], { orden: ordenCon({ X: PASO }), onIrAhora })
      expect(screen.getByText('Para volver más tarde (1)')).toBeTruthy()
      expect(screen.getByText(`Pasaste ${HORA}`)).toBeTruthy()
      await userEvent.press(screen.getByLabelText('Ir ahora a la parada 2 de solo cobro: Av. Cobro 2'))
      expect(onIrAhora).toHaveBeenCalledWith('X')
    })

    it('el cobro ofrece "Volver más tarde" en el orden compartido y no en el de cobros aparte', async () => {
      const onPosponerCobro = jest.fn()
      pintar([entrega('A', 1, 'Calle A 1'), entrega('B', 3, 'Calle B 3')], [cobro('X', 2, 'Av. Cobro 2')], { onPosponerCobro })
      await userEvent.press(screen.getByLabelText('Cobrar en Av. Cobro 2'))
      await userEvent.press(await screen.findByText('Volver más tarde'))
      expect(onPosponerCobro).toHaveBeenCalledWith('X')
    })

    it('con numeración vieja (los números chocan) el cobro no ofrece "Volver más tarde"', async () => {
      pintar([entrega('A', 1, 'Calle A 1')], [cobro('X', 1, 'Av. Cobro 1')], { onPosponerCobro: jest.fn() })
      await userEvent.press(screen.getByLabelText('Cobrar en Av. Cobro 1'))
      await screen.findByText('Efectivo').catch(() => null)
      expect(screen.queryByText('Volver más tarde')).toBeNull()
    })
  })

  describe('pantalla Llegué', () => {
    it('ofrece "Volver más tarde" entre "Entregué todo" y "No pude entregar", de un solo toque', async () => {
      const onVolverMasTarde = jest.fn()
      render(<LlegueParada parada={parada as never} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={jest.fn()} onVolverMasTarde={onVolverMasTarde} />)
      await userEvent.press(screen.getByLabelText('Volver más tarde'))
      expect(onVolverMasTarde).toHaveBeenCalledTimes(1)
    })

    it('sin la acción (solo lectura) no aparece', () => {
      render(<LlegueParada parada={parada as never} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={jest.fn()} />)
      expect(screen.queryByLabelText('Volver más tarde')).toBeNull()
    })
  })

  describe('"No pude entregar": atajo del motivo', () => {
    const montar = (onVolverMasTarde?: jest.Mock) => {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      return render(
        <QueryClientProvider client={qc}>
          <ReportarParada hojaDeRutaId="h1" parada={parada as never} numero={1} enviando={false} error={null} exigeFotoRemito={false}
            resultadoInicial="noEntregado" onCerrar={jest.fn()} onConfirmar={jest.fn()} onVolverMasTarde={onVolverMasTarde} />
        </QueryClientProvider>,
      )
    }

    it('con "Cerrado o sin nadie" pregunta "¿Pasás más tarde?" y ofrece volver más tarde', async () => {
      const onVolverMasTarde = jest.fn()
      montar(onVolverMasTarde)
      expect(screen.queryByText('¿Pasás más tarde?')).toBeNull()
      await userEvent.press(screen.getByText('Cerrado o sin nadie'))
      expect(screen.getByText('¿Pasás más tarde?')).toBeTruthy()
      await userEvent.press(screen.getByText('Volver más tarde'))
      expect(onVolverMasTarde).toHaveBeenCalledTimes(1)
    })

    it('con otro motivo no aparece', async () => {
      montar(jest.fn())
      await userEvent.press(screen.getByText('Dirección incorrecta'))
      expect(screen.queryByText('¿Pasás más tarde?')).toBeNull()
    })

    it('sin la acción (solo lectura) no aparece ni con "Cerrado o sin nadie"', async () => {
      montar()
      await userEvent.press(screen.getByText('Cerrado o sin nadie'))
      expect(screen.queryByText('¿Pasás más tarde?')).toBeNull()
    })
  })
})
