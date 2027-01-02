import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'
import { QueryClientProvider, focusManager, onlineManager, type QueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { crearQueryClient } from '@/core/query/queryClient'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { TEMAS, conTema, estilo } from '@/core/ui/fw/__testing__/tema'
import { themeColors } from '@/libs/theme'
import { clienteDeLista } from '@/features/clientes/__testing__/ayuda'
import { HojaEditarProveedor } from '@/features/proveedores/components/HojaEditarProveedor'
import { HojaEditarCliente } from '@/features/clientes/components/HojaEditarCliente'
import { ClienteForm } from '@/features/clientes/components/ClienteForm'
import { ProveedorForm } from '@/features/proveedores/components/ProveedorForm'
import type { PasoDeEdicion } from '../lib/edicion'

const mockShow = jest.fn()
const mockReplace = jest.fn()
let mockAncho = 390
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: mockReplace }), router: { back: jest.fn() } }))
jest.mock('expo-router/react-navigation', () => ({ useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []), usePreventRemove: () => jest.fn() }))
jest.mock('@/core/ui/Toast', () => ({ useToast: () => ({ show: mockShow }) }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn(), put: jest.fn() }, API_URL: '', ApiError: class ApiError extends Error {} }))
jest.mock('@/libs/useResponsive', () => ({
  ...jest.requireActual('@/libs/useResponsive'),
  useResponsive: () => ({ width: mockAncho, height: 844, isLarge: mockAncho >= 600, isTablet: mockAncho >= 768 }),
}))

const get = api.get as jest.Mock
const put = api.put as jest.Mock
type Registro = Record<string, unknown>
const TITULO = 'Otra persona cambió esto'
const ADMIN = ['MOD_PROVEEDORES', 'MOD_CLIENTES'].map(module => ({ module, canRead: true, canUpdate: true }))
const AUTORIZA = { module: 'CAP_AUTORIZAR_VENTA', canRead: true }

const BASE: Registro = {
  ...clienteDeLista(), cuit: '30-71234567-1', condicionIva: 'Monotributista', email: 'viejo@x.com', telefono: '111', direccion: 'Ruta 2 km 40',
  nombreFantasia: 'Sur', nombreContacto: 'Marta', localidad: 'Berisso', razonSocial: 'Vieja SRL', horario: [], franjaEntrega: [],
  puedeEditar: true, puedeEditarCondicionesPago: true, condicionesDeCompraFaltantes: [],
}
const CLIENTE: Registro = { ...BASE, id: 'c1', condicionesPagoCliente: [{ tipo: 'Contado', predeterminada: true }], topeCredito: 500000 }
const PROVEEDOR: Registro = { ...BASE, id: 'p1', tipo: 'Proveedor', condicionPago: { tipo: 'DiasDesdeFactura', dias: 30 } }

let qc: QueryClient
let servidor: Registro
const onClose = jest.fn()
const senal = (hay: boolean) => act(async () => { onlineManager.setOnline(hay); await new Promise(r => setTimeout(r, 50)) })
const cuerpo = (n = 0) => put.mock.calls[n]![1] as Registro
const tocar = (nombre: string, n = 0) => fireEvent.press(screen.getAllByRole('button', { name: nombre })[n]!)
const elegir = (nombre: string) => fireEvent.press(screen.getByRole('radio', { name: nombre }))
/** El «Guardar» del aviso: adentro de su ventana, no el del pie de la hoja. */
const guardarElegido = () => fireEvent.press(within(screen.getByLabelText(TITULO)).getByRole('button', { name: 'Guardar' }))
/** El dato, en el aviso: un grupo de opciones con su nombre. */
const grupo = (nombre: string) => within(screen.getByLabelText(TITULO)).queryAllByLabelText(nombre)
const sesion = (permissions: Registro[]) => useAuthStore.setState({ user: { id: 'u1', username: 'a', email: 'a@x.com', roles: ['Administrador'], permissions } as never })

const montar = (elemento: React.ReactElement, inicial: Registro) => {
  servidor = { ...inicial }
  qc = crearQueryClient({ retry: false })
  return render(<QueryClientProvider client={qc}>{elemento}</QueryClientProvider>)
}
const HOJAS = {
  cliente: { base: CLIENTE, hoja: (paso: PasoDeEdicion) => <HojaEditarCliente id="c1" paso={paso} onClose={onClose} /> },
  proveedor: { base: PROVEEDOR, hoja: (paso: PasoDeEdicion) => <HojaEditarProveedor id="p1" paso={paso} onClose={onClose} /> },
}

beforeEach(() => {
  jest.clearAllMocks()
  mockAncho = 390
  conTema('light')
  get.mockImplementation(async () => JSON.parse(JSON.stringify(servidor)))
  put.mockImplementation(async (_url: string, c: Registro) => { servidor = { ...servidor, ...JSON.parse(JSON.stringify(c)) }; return 'ok' })
  sesion([...ADMIN, AUTORIZA])
})
afterEach(async () => { await act(async () => { onlineManager.setOnline(true); focusManager.setFocused(undefined) }); qc?.clear() })

describe.each(['cliente', 'proveedor'] as const)('hoja corta de %s: otra persona cambió el mismo dato', tipo => {
  const { base, hoja } = HOJAS[tipo]
  const abrir = async () => {
    const vista = montar(hoja('contacto'), base)
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '222')
    return vista
  }
  const conConflicto = async (ajeno: Registro = { telefono: '333' }) => {
    const vista = await abrir()
    servidor = { ...servidor, ...ajeno }
    tocar('Guardar')
    await screen.findByText(TITULO)
    return vista
  }

  it('no guarda: avisa y muestra los dos valores, sin nada elegido', async () => {
    await conConflicto()
    expect(put).not.toHaveBeenCalled()
    expect(grupo('Teléfono')).toHaveLength(1)
    for (const nombre of ['Lo que cargaste: 222', 'Lo que quedó guardado: 333']) {
      expect(screen.getByRole('radio', { name: nombre }).props.accessibilityState).toMatchObject({ checked: false })
    }
    guardarElegido()
    expect(put).not.toHaveBeenCalled()
  })

  it('elegir lo mío lo guarda, con lo demás como lo dejó la otra persona', async () => {
    await conConflicto({ telefono: '333', localidad: 'Ensenada' })
    elegir('Lo que cargaste: 222')
    guardarElegido()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(put).toHaveBeenCalledTimes(1)
    expect(servidor).toMatchObject({ telefono: '222', localidad: 'Ensenada' })
  })

  it('elegir lo guardado deja ese dato y guarda el resto de lo cargado', async () => {
    await abrir()
    fireEvent.changeText(screen.getByLabelText('Persona de contacto'), 'Ana')
    servidor = { ...servidor, telefono: '333' }
    tocar('Guardar')
    await screen.findByText(TITULO)
    expect(grupo('Persona de contacto')).toHaveLength(0)
    elegir('Lo que quedó guardado: 333')
    guardarElegido()
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(cuerpo()).toMatchObject({ telefono: '333', nombreContacto: 'Ana' })
  })

  it('con dos datos en juego se elige cada uno', async () => {
    await abrir()
    fireEvent.changeText(screen.getByLabelText('Persona de contacto'), 'Ana')
    servidor = { ...servidor, telefono: '333', nombreContacto: '' }
    tocar('Guardar')
    await screen.findByText(TITULO)
    elegir('Lo que cargaste: 222')
    guardarElegido()
    expect(put).not.toHaveBeenCalled()
    elegir('Lo que quedó guardado: vacío')
    guardarElegido()
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(cuerpo()).toMatchObject({ telefono: '222', nombreContacto: '' })
  })

  it('cerrar el aviso vuelve a la hoja con lo escrito, y al guardar pregunta de nuevo', async () => {
    await conConflicto()
    tocar('Seguir editando')
    expect(screen.queryByText(TITULO)).toBeNull()
    expect(screen.getByLabelText('Teléfono').props.value).toBe('222')
    expect(onClose).not.toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
    tocar('Guardar')
    expect(await screen.findByText(TITULO)).toBeTruthy()
  })

  it('si mientras elige lo cambian otra vez, pregunta con el valor nuevo', async () => {
    await conConflicto()
    servidor = { ...servidor, telefono: '444' }
    elegir('Lo que cargaste: 222')
    guardarElegido()
    const nuevo = await screen.findByRole('radio', { name: 'Lo que quedó guardado: 444' })
    expect(nuevo.props.accessibilityState).toMatchObject({ checked: false })
    expect(screen.getByRole('radio', { name: 'Lo que cargaste: 222' }).props.accessibilityState).toMatchObject({ checked: false })
    expect(put).not.toHaveBeenCalled()
  })

  it.each([['las dos personas escribieron lo mismo', { telefono: '222' }], ['cambiaron otro dato', { localidad: 'Ensenada' }]])('no pregunta si %s', async (_caso, ajeno) => {
    await abrir()
    servidor = { ...servidor, ...ajeno }
    tocar('Guardar')
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(screen.queryByText(TITULO)).toBeNull()
    expect(servidor).toMatchObject({ ...ajeno, telefono: '222' })
  })

  it('un guardado que termina con la hoja ya cerrada avisa que no se guardó', async () => {
    const vista = await abrir()
    let contestar: () => void = () => undefined
    get.mockImplementationOnce(() => new Promise(r => { contestar = () => r(JSON.parse(JSON.stringify(servidor))) }))
    tocar('Guardar')
    await act(async () => { await new Promise(r => setTimeout(r, 50)) })
    vista.rerender(<QueryClientProvider client={qc}>{null}</QueryClientProvider>)
    servidor = { ...servidor, telefono: '333' }
    await act(async () => { contestar() })
    await waitFor(() => expect(mockShow).toHaveBeenCalledWith(expect.stringMatching(/^No se guardó: otra persona cambió lo mismo/), 'error'))
    expect(put).not.toHaveBeenCalled()
  })

  describe.each(TEMAS)('tema %s', tema => {
    it.each([390, 1194])('se ve con los colores del tema (ancho %i)', async ancho => {
      conTema(tema)
      mockAncho = ancho
      await conConflicto()
      expect(estilo(screen.getByText(TITULO)).color).toBe(themeColors[tema].text)
      expect(estilo(screen.getByRole('radio', { name: 'Lo que cargaste: 222' })).minHeight).toBeGreaterThanOrEqual(44)
      expect(screen.getByRole('button', { name: 'Seguir editando' })).toBeTruthy()
    })
  })
})

describe('cada dato se dice como en la pantalla', () => {
  it('el horario del cliente es un solo dato', async () => {
    montar(HOJAS.cliente.hoja('direccion'), { ...CLIENTE, horario: [{ dia: 1, desde: '08:00', hasta: '12:00' }] })
    fireEvent.changeText(await screen.findByLabelText('Hasta'), '14:00')
    servidor = { ...servidor, horario: [{ dia: 1, desde: '08:00', hasta: '12:00' }, { dia: 6, desde: '09:00', hasta: '13:00' }] }
    tocar('Guardar')
    await screen.findByText(TITULO)
    expect(grupo('Horario de entrega')).toHaveLength(1)
    expect(screen.getByRole('radio', { name: 'Lo que cargaste: L 08 a 14' })).toBeTruthy()
    elegir('Lo que quedó guardado: L 08 a 12 · S 09 a 13')
    guardarElegido()
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(cuerpo().horario).toEqual([{ dia: 1, desde: '08:00', hasta: '12:00' }, { dia: 6, desde: '09:00', hasta: '13:00' }])
  })

  it('el tope de crédito va en pesos, y elegir lo guardado no lo manda', async () => {
    montar(HOJAS.cliente.hoja('pago'), CLIENTE)
    fireEvent.changeText(await screen.findByLabelText('Tope de crédito'), '900000')
    servidor = { ...servidor, topeCredito: null }
    tocar('Guardar')
    await screen.findByText(TITULO)
    expect(screen.getByRole('radio', { name: /^Lo que cargaste: \$\s900\.000,00$/ })).toBeTruthy()
    elegir('Lo que quedó guardado: Sin tope')
    guardarElegido()
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(cuerpo()).not.toHaveProperty('topeCredito')
  })

  it('la condición de pago del proveedor (tipo y plazo) es un solo dato', async () => {
    montar(HOJAS.proveedor.hoja('pago'), PROVEEDOR)
    fireEvent.changeText(await screen.findByLabelText('Días'), '45')
    servidor = { ...servidor, condicionPago: { tipo: 'DiaFijoDelMes', diaDelMes: 10 } }
    tocar('Guardar')
    await screen.findByText(TITULO)
    expect(screen.getAllByRole('radio', { name: /^Lo que/ })).toHaveLength(2)
    expect(screen.getByRole('radio', { name: 'Lo que quedó guardado: Cuenta corriente, el día 10 de cada mes' })).toBeTruthy()
    elegir('Lo que cargaste: Cuenta corriente, 45 días desde la factura')
    guardarElegido()
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(cuerpo().condicionPago).toEqual({ tipo: 'DiasDesdeFactura', dias: 45 })
  })

  it('sin permiso para el tope, que el servidor lo tape o lo cambie no es un conflicto', async () => {
    sesion(ADMIN)
    montar(HOJAS.cliente.hoja('contacto'), CLIENTE)
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '222')
    servidor = { ...servidor, topeCredito: null }
    tocar('Guardar')
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(cuerpo()).not.toHaveProperty('topeCredito')
  })
})

describe('formulario completo', () => {
  it.each([
    ['cliente', CLIENTE, <ClienteForm key="c" id="c1" />, { pathname: '/(tabs)/socios/[id]', params: { id: 'c1' } }],
    ['proveedor', PROVEEDOR, <ProveedorForm key="p" id="p1" />, { pathname: '/(tabs)/proveedores/[id]', params: { id: 'p1' } }],
  ] as const)('%s: también pregunta, y al elegir guarda y vuelve a la ficha', async (_tipo, base, pantalla, destino) => {
    montar(pantalla, base)
    fireEvent.changeText(await screen.findByLabelText('Teléfono'), '222')
    servidor = { ...servidor, telefono: '333' }
    tocar('Guardar cambios')
    await screen.findByText(TITULO)
    expect(put).not.toHaveBeenCalled()
    elegir('Lo que cargaste: 222')
    guardarElegido()
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(destino))
    expect(servidor.telefono).toBe('222')
  })
})
