import React from 'react'
import { ScrollView } from 'react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { elegirDepositoDeSesion } from '@/features/deposito-sesion/lib/depositoDeSesion'
import { EventoSheet } from '../EventoSheet'
import { ListaDeEventos } from '../ListaDeEventos'
import { TarjetaDeEvento } from '../TarjetaDeEvento'
import { NuevaTareaSheet } from '../NuevaTareaSheet'
import { NuevoEventoSheet } from '../NuevoEventoSheet'
import type { EventoConTarea } from '../tarea'

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: (url: string, body?: unknown) => mockPost(url, body) },
}))

const pagina = (items: unknown[]) => ({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1, hasNextPage: false })
const CLIENTES = pagina([
  { id: 'c1', direccion: 'Mitre 123', razonSocial: 'Kiosco Sol SRL' },
  { id: 'c2', direccion: 'Belgrano 5', razonSocial: 'Almacén Luna' },
])
const usuario = (permisos: string[], otros: Record<string, unknown> = {}) =>
  useAuthStore.setState({ user: { id: 'u1', username: 'v', roles: ['Empleado'], permissions: permisos.map((module) => ({ module, canRead: true })), ...otros } as never })
const conCliente = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>)
const urls = () => mockGet.mock.calls.map(([u]) => String(u))
const enviado = () => mockPost.mock.calls.slice(-1)[0][1] as Record<string, unknown>

describe.each(TEMAS)('Recordatorio privado con cliente (%s)', (tema) => {
  beforeEach(() => {
    jest.clearAllMocks()
    storage.clearAll()
    conTema(tema)
    usuario(['MOD_CLIENTES'])
    mockGet.mockImplementation(async (url: string) => (url.startsWith('/api/v1/socios-comerciales') ? CLIENTES : []))
    mockPost.mockResolvedValue('id')
  })

  const nuevo = () => conCliente(<NuevoEventoSheet fecha="2026-10-22" onCerrar={jest.fn()} onCreado={jest.fn()} />)
  const guardar = async () => {
    const antes = mockPost.mock.calls.length
    await userEvent.press(screen.getByLabelText('Guardar evento'))
    await waitFor(() => expect(mockPost.mock.calls.length).toBe(antes + 1))
  }
  const elegir = async (busqueda: string, fila: string) => {
    await userEvent.type(screen.getByLabelText('Cliente (opcional)'), busqueda)
    await userEvent.press(await screen.findByLabelText(fila))
  }

  it('el cliente se elige, se cambia y se quita, y viaja como socioComercialId', async () => {
    nuevo()
    await userEvent.type(screen.getByLabelText('Título'), 'Visitar')
    // Es opcional: no lista ni pide clientes hasta que se busca uno.
    expect(urls().some((u) => u.startsWith('/api/v1/socios-comerciales'))).toBe(false)
    expect(screen.queryByLabelText('Mitre 123, Kiosco Sol SRL')).toBeNull()

    await elegir('mit', 'Mitre 123, Kiosco Sol SRL')
    await guardar()
    expect(enviado()).toMatchObject({ socioComercialId: 'c1', visibilidad: 'Personal' })

    await userEvent.press(screen.getByLabelText('Mitre 123, Tocá para quitarlo o elegir otro'))
    expect(screen.getByLabelText('Cliente (opcional)').props.value).toBe('')
    await elegir('bel', 'Belgrano 5, Almacén Luna')
    await guardar()
    expect(enviado()).toMatchObject({ socioComercialId: 'c2' })

    await userEvent.press(screen.getByLabelText('Belgrano 5, Tocá para quitarlo o elegir otro'))
    await guardar()
    expect(enviado()).not.toHaveProperty('socioComercialId')
  })

  it('al buscar, el campo del cliente sube: con el teclado abierto los resultados quedan a la vista', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype as any, 'scrollTo').mockImplementation(() => {})
    nuevo()
    fireEvent(screen.getByTestId('elegir-cliente'), 'layout', { nativeEvent: { layout: { x: 0, y: 700, width: 300, height: 90 } } })
    expect(scrollTo).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Cliente (opcional)'), 'mit')
    await screen.findByLabelText('Mitre 123, Kiosco Sol SRL')
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 700, animated: true })
    scrollTo.mockRestore()
  })

  it('sin permiso de ver clientes no ofrece el campo y el evento se guarda igual', async () => {
    usuario([])
    nuevo()
    expect(screen.queryByLabelText('Cliente (opcional)')).toBeNull()
    await userEvent.type(screen.getByLabelText('Título'), 'Visitar')
    await guardar()
    expect(enviado()).not.toHaveProperty('socioComercialId')
  })

  it('el formulario dice quién ve el evento', async () => {
    usuario(['CAP_VER_TESORERIA'])
    nuevo()
    expect(screen.getByText('Solo lo ves vos.')).toBeTruthy()
    await userEvent.press(screen.getByRole('radio', { name: 'Administración' }))
    expect(screen.getByText('Lo ve la gestión de la empresa.')).toBeTruthy()
    expect(screen.queryByText('Solo lo ves vos.')).toBeNull()
  })

  it.each([
    ['Personal', 'Solo lo ves vos.'],
    ['Administracion', 'Lo ve la gestión de la empresa.'],
  ])('el detalle (%s) dice quién lo ve y el cliente', async (visibilidad, quien) => {
    mockGet.mockImplementation(async () => ({
      id: 'e1', tipo: 'Manual', titulo: 'Visitar', fechaInicio: '2026-10-22', socioComercialId: 'c1', socioNombre: 'Kiosco Sol SRL',
      avisarDiasAntes: 1, visibilidad, ocurrencias: [],
    }))
    const evento = { clave: 'evento:e1:2026-10-22', origenId: 'e1', origen: 'Manual', tipo: 'Manual', estado: 'Pendiente', esFinanciero: false, fecha: '2026-10-22', titulo: 'Visitar' } as EventoConTarea
    conCliente(<EventoSheet evento={evento} hoy="2026-10-22" onCerrar={jest.fn()} onMovido={jest.fn()} onReprogramado={jest.fn()} />)
    expect(await screen.findByText('Cliente: Kiosco Sol SRL')).toBeTruthy()
    expect(screen.getByText(quien)).toBeTruthy()
  })

  describe('en el calendario', () => {
    const base = { clave: 'e1', origenId: 'e1', fecha: '2026-10-22', tipo: 'Manual', origen: 'Manual', estado: 'Pendiente', titulo: 'Visitar', socioNombre: 'Kiosco Sol' } as EventoConTarea
    const tarjeta = (e: EventoConTarea) => <TarjetaDeEvento evento={e} onPress={jest.fn()} />
    const agenda = (e: EventoConTarea) => <ListaDeEventos dias={['2026-10-22']} hoy="2026-10-22" porDia={new Map([['2026-10-22', [e]]])} onAbrir={jest.fn()} etiqueta="Agenda" />

    it.each([['la tarjeta', tarjeta], ['la agenda', agenda]])('%s dice "Hecho" de un recordatorio cumplido y "Pagado" de un servicio', (_lugar, dibujar) => {
      const { rerender } = render(dibujar({ ...base, estado: 'Pagado' }))
      expect(screen.getByText('Hecho')).toBeTruthy()
      rerender(dibujar({ ...base, estado: 'Pagado', tipo: 'ServicioRecurrente' }))
      expect(screen.getByText('Pagado')).toBeTruthy()
    })

    it.each([['la tarjeta', tarjeta], ['la agenda', agenda]])('%s dice "Solo vos" y el cliente; lo demás sigue diciendo de dónde es', (_lugar, dibujar) => {
      const { rerender } = render(dibujar({ ...base, propietarioId: 'u1' }))
      expect(screen.getByText('Solo vos')).toBeTruthy()
      expect(screen.queryByText('Empresa')).toBeNull()
      expect(screen.getByText('Kiosco Sol')).toBeTruthy()

      rerender(dibujar({ ...base, propietarioId: 'u1', depositoId: 'd1', depositoNombre: 'Central' }))
      expect(screen.getByText('Solo vos')).toBeTruthy()

      rerender(dibujar(base))
      expect(screen.getByText('Empresa')).toBeTruthy()
      rerender(dibujar({ ...base, depositoId: 'd1', depositoNombre: 'Central', tipoTarea: 'General' }))
      expect(screen.getByText('Central')).toBeTruthy()
      // En una tarea el socio puede ser un proveedor: la tarjeta queda como estaba.
      expect(screen.queryByText('Kiosco Sol')).toBeNull()
    })
  })

  describe('Nueva tarea dice que la ve todo el depósito', () => {
    const tarea = () => conCliente(<NuevaTareaSheet fecha="2026-10-22" onCerrar={jest.fn()} onCreado={jest.fn()} />)

    it('nombra el depósito de la sesión, que puede no ser el del perfil', async () => {
      usuario(['CAP_VER_TODOS_LOS_DEPOSITOS'], { depositoId: '11111111-1111-1111-1111-111111111111', depositoNombre: 'Depósito Central' })
      elegirDepositoDeSesion('u1', '22222222-2222-2222-2222-222222222222')
      mockGet.mockImplementation(async (url: string) =>
        url.startsWith('/api/v1/Depositos') ? [{ id: '11111111-1111-1111-1111-111111111111', nombre: 'Depósito Central' }, { id: '22222222-2222-2222-2222-222222222222', nombre: 'Chaves' }] : [])
      tarea()
      expect(await screen.findByText('Se registra en Chaves y la ve todo su equipo.')).toBeTruthy()
    })

    it('con el depósito propio usa el nombre del perfil', () => {
      usuario([], { depositoId: '11111111-1111-1111-1111-111111111111', depositoNombre: 'Depósito Central' })
      tarea()
      expect(screen.getByText('Se registra en Depósito Central y la ve todo su equipo.')).toBeTruthy()
      // Quien registra en su depósito no pide la lista (exige MOD_STOCK).
      expect(urls()).not.toContain('/api/v1/Depositos')
    })

    it('sin el nombre, igual lo dice', () => {
      usuario([])
      tarea()
      expect(screen.getByText('Se registra en tu depósito y la ve todo su equipo.')).toBeTruthy()
    })
  })
})
