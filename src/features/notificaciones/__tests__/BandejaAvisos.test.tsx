/**
 * Bandeja de avisos (9B, fila "Bandeja de avisos y push en mobile"): lo que manda el servidor, sin
 * inventar nada. Tocar un aviso lo marca leído y, si mobile tiene la pantalla, lleva ahí; si la
 * acción es de la web (talonarios, caja…), lo dice en vez de navegar a una pantalla rota.
 */
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { marcaDePastilla, themeColors } from '@/libs/theme'
import { useActualizacionLista } from '@/core/updates/useActualizacionPendiente'
import { BandejaAvisos } from '../BandejaAvisos'

const mockReload = jest.fn()
jest.mock('expo-updates', () => ({ isEnabled: true, reloadAsync: () => mockReload() }))

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  api: { get: (url: string) => mockGet(url), post: (url: string, body?: unknown) => mockPost(url, body) },
}))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false }),
}))
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  DrawerActions: { openDrawer: jest.fn() },
}))

const aviso = (o: Record<string, unknown>) => ({
  tipo: 'VentaAutorizada', severidad: 'Info', presentacion: 'Toast', leida: false, fechaCreacion: '2026-10-16T12:05:00Z', ...o,
})
const VENTA = aviso({ id: 'n1', titulo: 'Venta A00421 autorizada', mensaje: 'Ya podés prepararla.', accion: { destino: 'Venta', entidadId: 'v-9', etiqueta: 'Ver venta' } })
const CHEQUE = aviso({
  id: 'n3', tipo: 'ChequePorVencer', titulo: 'Un cheque vence el 20/10', mensaje: 'Revisalo.',
  accion: { destino: 'Cheques', entidadId: null, etiqueta: 'Ver cheques' },
})
const TALONARIO = aviso({
  id: 'n2', tipo: 'TalonarioRemitoPorVencer', titulo: 'El CAI vence el 20/10', mensaje: 'Cargá un talonario nuevo.',
  accion: { destino: 'ConfiguracionFacturacion', entidadId: null, etiqueta: 'Cargar talonario' },
})
const LEIDO = aviso({ id: 'n3', tipo: 'ResumenSemanal', titulo: 'Tu semana', mensaje: '3 vencimientos', leida: true, fechaCreacion: '2026-10-02T21:10:00Z' })

const VIAJE = aviso({
  id: 'n5', tipo: 'ViajeSinUbicacion', titulo: 'Viaje HR-12 sin ubicación', mensaje: 'No manda su ubicación.',
  accion: { destino: 'Viaje', entidadId: 'h-7', etiqueta: 'Ver viaje' },
})

const urls = () => mockGet.mock.calls.map(([u]) => String(u))

function pintar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><BandejaAvisos /></QueryClientProvider>)
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-16T18:00:00Z'))
  mockGet.mockResolvedValue({ items: [VENTA, TALONARIO, CHEQUE, LEIDO], noLeidas: 3, hayMas: false })
  mockPost.mockResolvedValue(1)
  mockReload.mockResolvedValue(undefined)
  useActualizacionLista.setState({ pendiente: false })
})
afterEach(() => jest.restoreAllMocks())

describe('Bandeja de avisos', () => {
  it('con una versión nueva bajada, la muestra arriba y tocar Actualizar recarga la app', async () => {
    useActualizacionLista.setState({ pendiente: true })
    pintar()
    expect(await screen.findByText('Hay una versión nueva de Forward. Tocá Actualizar para usarla.')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Actualizar la app' }))
    expect(mockReload).toHaveBeenCalledTimes(1)
  })

  it('sin versión nueva no aparece el aviso de actualización', async () => {
    pintar()
    expect(await screen.findByText('Venta A00421 autorizada')).toBeTruthy()
    expect(screen.queryByTestId('aviso-actualizacion-bandeja')).toBeNull()
  })

  it('agrupa por día y marca en texto lo que no se leyó y lo crítico', async () => {
    mockGet.mockResolvedValue({ items: [aviso({ id: 'c1', tipo: 'PagoProveedorVencido', severidad: 'Critica', titulo: 'Norte venció ayer', mensaje: 'Sin pagar.' }), LEIDO], noLeidas: 1, hayMas: false })
    pintar()
    expect(await screen.findByText('HOY · VIERNES 16/10')).toBeTruthy()
    expect(screen.getByText('VIERNES 2/10')).toBeTruthy()
    const critico = screen.getByLabelText('Norte venció ayer, sin leer')
    expect(within(critico).getByText(/Sin leer/)).toBeTruthy()
    expect(within(critico).getByText('Crítica')).toBeTruthy()
    const leido = screen.getByLabelText('Tu semana')
    expect(within(leido).queryByText(/Sin leer/)).toBeNull()
    expect(screen.getByLabelText('Sin leer · 1')).toBeTruthy()
  })


  it('muestra los avisos del servidor con su tipo, hora y cuántos quedan sin leer', async () => {
    pintar()
    expect(await screen.findByText('Venta A00421 autorizada')).toBeTruthy()
    expect(urls()).toContain('/api/v1/Notificaciones?SoloNoLeidas=false&Limite=30')
    expect(screen.getByText('2 sin leer')).toBeTruthy()
    const fila = screen.getByLabelText('Venta A00421 autorizada, sin leer')
    expect(within(fila).getByText(/^Ventas · Hace /)).toBeTruthy()
    expect(within(fila).getByText('Ya podés prepararla.')).toBeTruthy()
    expect(screen.getByLabelText('Tu semana')).toBeTruthy()
  })

  it('tocar un aviso con pantalla en mobile lo marca leído y lleva a la ficha', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Venta A00421 autorizada, sin leer'))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Notificaciones/marcar-leidas', { ids: ['n1'] })
    expect(mockPush).toHaveBeenCalledWith('/ventas/v-9')
    expect(within(screen.getByLabelText('Venta A00421 autorizada, sin leer')).getByText('Ver venta')).toBeTruthy()
  })

  it('tocar el aviso de viaje sin ubicación abre la consola con ese viaje', async () => {
    mockGet.mockResolvedValue({ items: [VIAJE], noLeidas: 1, hayMas: false })
    pintar()
    await userEvent.press(await screen.findByLabelText('Viaje HR-12 sin ubicación, sin leer'))
    expect(mockPush).toHaveBeenCalledWith('/logistica/consola?id=h-7')
  })

  it('un aviso que se resuelve en la web lo dice y no navega', async () => {
    pintar()
    const fila = await screen.findByLabelText('Un cheque vence el 20/10, sin leer')
    expect(within(fila).getByText('Ver cheques: se abre desde la web')).toBeTruthy()
    await userEvent.press(fila)
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Notificaciones/marcar-leidas', { ids: ['n3'] })
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('S9: los avisos fiscales (talonarios, CAI, remitos sin factura) no se ven en mobile', async () => {
    pintar()
    await screen.findByText('Venta A00421 autorizada')
    expect(screen.queryByLabelText('El CAI vence el 20/10, sin leer')).toBeNull()
    expect(screen.queryByText('El CAI vence el 20/10')).toBeNull()
  })

  it('tocar un aviso ya leído no lo vuelve a marcar', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Tu semana'))
    expect(mockPost).not.toHaveBeenCalled()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('"Marcar todas como leídas" manda la bandeja entera y vuelve a pedirla', async () => {
    pintar()
    await screen.findByText('Venta A00421 autorizada')
    mockGet.mockResolvedValue({ items: [{ ...VENTA, leida: true }], noLeidas: 0, hayMas: false })
    await userEvent.press(screen.getByLabelText('Marcar todas como leídas'))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Notificaciones/marcar-leidas', {})
    expect(await screen.findByText('Todo leído')).toBeTruthy()
    expect(screen.getByLabelText('Marcar todas como leídas').props.accessibilityState.disabled).toBe(true)
  })

  it('"Sin leer" pide solo las no leídas', async () => {
    pintar()
    await screen.findByText('Venta A00421 autorizada')
    await userEvent.press(screen.getByLabelText(/^Sin leer/))
    await waitFor(() => expect(urls()).toContain('/api/v1/Notificaciones?SoloNoLeidas=true&Limite=30'))
  })

  it('"Ver avisos anteriores" sigue desde el último con el cursor del servidor', async () => {
    mockGet.mockResolvedValueOnce({ items: [VENTA, CHEQUE], noLeidas: 2, hayMas: true })
    mockGet.mockResolvedValueOnce({ items: [LEIDO], noLeidas: 2, hayMas: false })
    pintar()
    await userEvent.press(await screen.findByText('Ver avisos anteriores'))
    expect(await screen.findByText('Tu semana')).toBeTruthy()
    expect(urls()[1]).toBe('/api/v1/Notificaciones?SoloNoLeidas=false&Limite=30&AntesDe=2026-10-16T12%3A05%3A00Z&AntesDeId=n3')
    expect(screen.queryByText('Ver avisos anteriores')).toBeNull()
  })

  it('sin avisos lo dice, y si la bandeja no carga se ve el error y se puede reintentar', async () => {
    mockGet.mockRejectedValueOnce(new Error('Sin conexión con el servidor'))
    pintar()
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('Sin conexión con el servidor')).toBeTruthy()
    mockGet.mockResolvedValue({ items: [], noLeidas: 0, hayMas: false })
    await userEvent.press(screen.getByText('Reintentar'))
    expect(await screen.findByText('No tenés avisos.')).toBeTruthy()
  })

  it('el engranaje lleva a las preferencias', async () => {
    pintar()
    await screen.findByText('Venta A00421 autorizada')
    await userEvent.press(screen.getByLabelText('Preferencias de avisos'))
    expect(mockPush).toHaveBeenCalledWith('/avisos/preferencias')
  })

  it('los avisos salen de eventos: no hay "crear aviso", hay "Nuevo evento" que abre el calendario con la hoja', async () => {
    pintar()
    await screen.findByText('Venta A00421 autorizada')
    expect(screen.queryByLabelText('Crear aviso')).toBeNull()
    await userEvent.press(screen.getByLabelText('Nuevo evento'))
    expect(mockPush).toHaveBeenCalledWith('/calendario?nuevo=1')
    await userEvent.press(screen.getByLabelText('Calendario'))
    expect(mockPush).toHaveBeenCalledWith('/calendario')
  })
})

describe('Avisos como venta (propuesta Cuenta, frames 8 a 11)', () => {
  const estilo = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>

  it('"Calendario | Avisos N" son pastillas dentro del cuerpo, arriba de "Todos / Sin leer · N"', async () => {
    pintar()
    await screen.findByText('Venta A00421 autorizada')
    const vista = screen.getByTestId('vista-calendario-avisos')
    expect(estilo(within(vista).getByRole('tab', { name: 'Avisos (2)' }))).toMatchObject(marcaDePastilla(themeColors.light, true).caja)
    const avisos = within(vista).getByRole('tab', { name: 'Avisos (2)' })
    expect(avisos.props.accessibilityState.selected).toBe(true)
    expect(within(vista).getByRole('tab', { name: 'Calendario' }).props.accessibilityState.selected).toBe(false)
    // En el orden del árbol: primero la vista y después el filtro, los dos en el cuerpo.
    const orden = screen.UNSAFE_root
      .findAll((n) => typeof n.type === 'string' && (n.props.testID === 'vista-calendario-avisos' || n.props.accessibilityLabel === 'Filtrar avisos'))
      .map((n) => n.props.testID ?? n.props.accessibilityLabel)
    expect([...new Set(orden)]).toEqual(['vista-calendario-avisos', 'Filtrar avisos'])
    // Ya no hay solapas pegadas a la barra superior.
    expect(screen.queryAllByRole('tab').every((t) => within(vista).queryByLabelText(t.props.accessibilityLabel) !== null)).toBe(true)
  })

  it('cada aviso va en tarjeta sin borde: sin leer en blanco con su etiqueta, leído en blanco', async () => {
    pintar()
    const sinLeer = await screen.findByLabelText('Venta A00421 autorizada, sin leer')
    expect(estilo(sinLeer)).toEqual(expect.objectContaining({ backgroundColor: themeColors.light.surface }))
    expect(estilo(sinLeer).borderWidth ?? 0).toBe(0)
    expect(within(sinLeer).getByText(/Sin leer/)).toBeTruthy()
    const leido = screen.getByLabelText('Tu semana')
    expect(estilo(leido)).toEqual(expect.objectContaining({ backgroundColor: themeColors.light.surface }))
    expect(estilo(leido).borderWidth ?? 0).toBe(0)
  })

  it('"Crítica" va en rojo con su texto', async () => {
    mockGet.mockResolvedValue({ items: [aviso({ id: 'c1', tipo: 'PagoProveedorVencido', severidad: 'Critica', leida: true, titulo: 'Norte venció', mensaje: 'Sin pagar.' })], noLeidas: 0, hayMas: false })
    pintar()
    const fila = await screen.findByLabelText('Norte venció')
    expect(within(fila).getByLabelText('Estado: Crítica')).toBeTruthy()
  })

  it('mientras carga muestra esqueletos con la forma de las tarjetas', async () => {
    mockGet.mockReturnValue(new Promise(() => {}))
    pintar()
    expect(await screen.findByLabelText('Cargando')).toBeTruthy()
    expect(screen.getAllByTestId('esqueleto-fila')).toHaveLength(2)
  })

  it('"Nuevo evento" es un enlace, no un botón con borde', async () => {
    pintar()
    await screen.findByText('Venta A00421 autorizada')
    const enlace = screen.getByRole('button', { name: 'Nuevo evento' })
    expect(estilo(within(enlace).getByText('Nuevo evento')).color).toBe(themeColors.light.brandInk)
    expect(estilo(enlace).borderWidth ?? 0).toBe(0)
  })
})
