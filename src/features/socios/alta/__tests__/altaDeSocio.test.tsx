import React from 'react'
import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { api, ApiError } from '@/core/api/client'
import { useThemeStore } from '@/libs/theme'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { AltaDeSocio } from '../components/AltaDeSocio'

const mockReplace = jest.fn()
const mockPush = jest.fn()
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: mockReplace }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({ useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []) }))
jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn(), post: jest.fn(), put: jest.fn() }, API_URL: '' }))
jest.mock('@/core/hooks/useDebouncedValue', () => ({ useDebouncedValue: <T,>(v: T) => v }))

const get = api.get as jest.Mock
const post = api.post as jest.Mock
const PERMISOS_TODOS = [
  { module: 'MOD_CLIENTES', canRead: true, canCreate: true, canUpdate: true },
  { module: 'MOD_PROVEEDORES', canRead: true, canCreate: true, canUpdate: true },
]
const CUIT = '30-71234567-1'

const escribir = (etiqueta: string | RegExp, valor: string) => fireEvent.changeText(screen.getByLabelText(etiqueta), valor)
const apretar = (nombre: string | RegExp) => userEvent.press(screen.getByRole('button', { name: nombre }))

async function quienEsCliente(extra: { cuit?: string; razon?: string } = {}) {
  escribir('CUIT', extra.cuit ?? CUIT)
  escribir(/Razón social/, extra.razon ?? 'Graciela Ruiz')
  await apretar('Siguiente')
}
async function entregaCliente() {
  escribir('Calle y número', 'Av. del Valle 89')
  escribir('Localidad', 'La Plata')
  escribir('Nombre del local', 'Kiosco Chela')
  await apretar('Siguiente')
}
async function contactoCliente() {
  escribir('Nombre de contacto', 'Chela')
  escribir('Teléfono', '1146582291')
  await apretar('Revisar')
}

beforeEach(() => {
  jest.clearAllMocks()
  get.mockResolvedValue(pagina([], 0))
  post.mockResolvedValue('nuevo-id')
  conPermisos(PERMISOS_TODOS)
})

describe.each([
  ['light', 390],
  ['dark', 390],
  ['light', 820],
  ['dark', 820],
] as const)('alta de socio (%s, ancho %i)', (modo, ancho) => {
  beforeEach(() => {
    useThemeStore.setState({ mode: modo })
    mockDims.mockReturnValue({ width: ancho, height: 900, scale: 2, fontScale: 1 })
  })

  describe('cliente', () => {
    it('arranca en "Quién es" con la condición frente al IVA sin elegir', () => {
      renderConQuery(<AltaDeSocio tipoInicial="cliente" />)
      expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
      expect(screen.getByRole('radio', { name: 'Lo defino al facturar' })).toBeTruthy()
    })

    it('exige CUIT y razón social antes de pasar al siguiente paso', async () => {
      renderConQuery(<AltaDeSocio tipoInicial="cliente" />)
      await apretar('Siguiente')
      expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
      expect(screen.getByText('El CUIT es requerido')).toBeTruthy()
      expect(screen.getByText('La razón social es requerida.')).toBeTruthy()
    })

    it('exige dirección, localidad, local y contacto; con todo, guarda con la IVA vacía y abre la ficha', async () => {
      renderConQuery(<AltaDeSocio tipoInicial="cliente" />)
      await quienEsCliente()
      await apretar('Siguiente')
      expect(screen.getByText('Paso 2 de 4')).toBeTruthy()
      expect(screen.getByText('Falta la localidad: la usamos para armar el recorrido.')).toBeTruthy()
      await entregaCliente()
      await contactoCliente()
      await apretar('Guardar')
      await waitFor(() => expect(post).toHaveBeenCalled())
      const body = post.mock.calls[0][1]
      expect(body).toMatchObject({ tipoRaw: 0, direccion: 'Av. del Valle 89', localidad: 'La Plata', nombreFantasia: 'Kiosco Chela', nombreContacto: 'Chela', condicionIva: '' })
      expect(await screen.findByText(/quedó guardado/)).toBeTruthy()
    })

    it('"Guardar y vender" crea el cliente y abre la venta con él', async () => {
      renderConQuery(<AltaDeSocio tipoInicial="cliente" />)
      await quienEsCliente()
      await apretar('Siguiente')
      await entregaCliente()
      await contactoCliente()
      await apretar('Guardar y vender')
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith({ pathname: '/(tabs)/ventas/nueva', params: { clienteId: 'nuevo-id' } }))
    })

    it('un CUIT que no cierra frena el paso', async () => {
      renderConQuery(<AltaDeSocio tipoInicial="cliente" />)
      await quienEsCliente({ cuit: '30-71234567-9' })
      expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
    })

    it('el alta provisoria se guarda solo con la razón social', async () => {
      renderConQuery(<AltaDeSocio tipoInicial="cliente" />)
      await apretar('No tengo el CUIT ahora')
      expect(screen.getByText('Paso 1 de 1')).toBeTruthy()
      escribir(/Razón social/, 'Graciela Ruiz')
      await apretar('Guardar como provisorio')
      await waitFor(() => expect(post).toHaveBeenCalled())
      expect(post.mock.calls[0][1]).toMatchObject({ razonSocial: 'Graciela Ruiz' })
    })

    it('si el CUIT ya es de un cliente, avisa, ofrece la ficha y no deja seguir', async () => {
      get.mockResolvedValue(pagina([clienteDeLista({ id: 'c9', cuit: CUIT, razonSocial: 'Otra Razón' })], 1))
      renderConQuery(<AltaDeSocio tipoInicial="cliente" />)
      escribir('CUIT', CUIT)
      escribir(/Razón social/, 'Graciela Ruiz')
      expect(await screen.findByText(/Ya existe un cliente con este CUIT: Otra Razón/)).toBeTruthy()
      await apretar('Ver la ficha')
      expect(mockPush).toHaveBeenCalled()
      await apretar('Siguiente')
      expect(screen.getByText('Paso 1 de 4')).toBeTruthy()
    })

    it('si el servidor dice que el CUIT está en uso, vuelve al primer paso y lo marca', async () => {
      post.mockRejectedValue(new ApiError(400, 'El CUIT ya lo usa otro socio activo del mismo tipo.', undefined, 'SocioCuitEnUso'))
      renderConQuery(<AltaDeSocio tipoInicial="cliente" />)
      await quienEsCliente()
      await apretar('Siguiente')
      await entregaCliente()
      await contactoCliente()
      await apretar('Guardar')
      await waitFor(() => expect(screen.getByText('Paso 1 de 4')).toBeTruthy())
    })

    it('si el servidor rechaza, muestra el aviso con Reintentar y conserva lo cargado', async () => {
      post.mockRejectedValueOnce(new ApiError(400, 'No pudimos guardar: dato inválido'))
      renderConQuery(<AltaDeSocio tipoInicial="cliente" />)
      await quienEsCliente()
      await apretar('Siguiente')
      await entregaCliente()
      await contactoCliente()
      await apretar('Guardar')
      expect(await screen.findByText('No pudimos guardar el cliente.')).toBeTruthy()
      expect(screen.getByText('Paso 4 de 4')).toBeTruthy()
      await apretar('Reintentar')
      await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
      expect(post.mock.calls[1][1]).toMatchObject({ razonSocial: 'Graciela Ruiz', direccion: 'Av. del Valle 89' })
    })
  })

  describe('proveedor', () => {
    it('pide CUIT y razón social, y la franja de entrega es opcional', async () => {
      renderConQuery(<AltaDeSocio tipoInicial="proveedor" />)
      expect(screen.getByText('Paso 1 de 3')).toBeTruthy()
      await apretar('Siguiente')
      expect(screen.getByText('Paso 1 de 3')).toBeTruthy()
      escribir('CUIT', CUIT)
      escribir(/Razón social/, 'Distribuidora Sur')
      await apretar('Siguiente')
      expect(screen.getByText('Paso 2 de 3')).toBeTruthy()
      await apretar('Revisar')
      await apretar('Guardar proveedor')
      await waitFor(() => expect(post).toHaveBeenCalled())
      const body = post.mock.calls[0][1]
      expect(body).toMatchObject({ tipoRaw: 1, razonSocial: 'Distribuidora Sur', condicionIva: '' })
      expect(await screen.findByText(/quedó guardado/)).toBeTruthy()
    })

    it('guardado sin franja de entrega avisa que falta y no dice que ya se puede usar en compras', async () => {
      renderConQuery(<AltaDeSocio tipoInicial="proveedor" />)
      escribir('CUIT', CUIT)
      escribir(/Razón social/, 'Distribuidora Sur')
      await apretar('Siguiente')
      await apretar('Revisar')
      await apretar('Guardar proveedor')
      expect(await screen.findByText('Falta cargar la franja de entrega: hasta entonces no se le pueden hacer compras.')).toBeTruthy()
      expect(screen.queryByText('Ya lo podés usar en tus compras.')).toBeNull()
      await apretar('Completar las condiciones de compra')
      expect(mockReplace).toHaveBeenCalledWith({ pathname: '/(tabs)/proveedores/[id]', params: { id: 'nuevo-id' } })
    })

    it('guardado con franja y condición de pago conserva el texto de siempre', async () => {
      renderConQuery(<AltaDeSocio tipoInicial="proveedor" />)
      escribir('CUIT', CUIT)
      escribir(/Razón social/, 'Distribuidora Sur')
      await apretar('Siguiente')
      await apretar('Agregar horario')
      await apretar('L a V')
      await apretar('Revisar')
      await apretar('Guardar proveedor')
      expect(await screen.findByText('Ya lo podés usar en tus compras.')).toBeTruthy()
      expect(screen.queryByText(/Falta cargar/)).toBeNull()
      expect(screen.getByRole('button', { name: 'Ver el proveedor' })).toBeTruthy()
    })

    it('sin CUIT no avanza: el proveedor no tiene alta provisoria', async () => {
      renderConQuery(<AltaDeSocio tipoInicial="proveedor" />)
      escribir(/Razón social/, 'Distribuidora Sur')
      await apretar('Siguiente')
      expect(screen.getByText('Paso 1 de 3')).toBeTruthy()
      expect(screen.queryByText('No tengo el CUIT ahora')).toBeNull()
    })

    it('si el CUIT ya es de un cliente, solo informa y deja seguir', async () => {
      get.mockResolvedValue(pagina([clienteDeLista({ id: 'c9', cuit: CUIT, razonSocial: 'Otra Razón' })], 1))
      renderConQuery(<AltaDeSocio tipoInicial="proveedor" />)
      escribir('CUIT', CUIT)
      escribir(/Razón social/, 'Distribuidora Sur')
      expect(await screen.findByText(/Este CUIT ya está cargado como cliente/)).toBeTruthy()
      await apretar('Siguiente')
      expect(screen.getByText('Paso 2 de 3')).toBeTruthy()
    })

    it('si el servidor rechaza, muestra el aviso con Reintentar', async () => {
      post.mockRejectedValueOnce(new ApiError(400, 'No pudimos guardar: dato inválido'))
      renderConQuery(<AltaDeSocio tipoInicial="proveedor" />)
      escribir('CUIT', CUIT)
      escribir(/Razón social/, 'Distribuidora Sur')
      await apretar('Siguiente')
      await apretar('Revisar')
      await apretar('Guardar proveedor')
      expect(await screen.findByText('No pudimos guardar el proveedor.')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    })
  })

  it('sin permiso de crear clientes ni proveedores, muestra el estado sin permiso', () => {
    conPermisos([{ module: 'MOD_CLIENTES', canRead: true }])
    renderConQuery(<AltaDeSocio tipoInicial="cliente" />)
    expect(screen.getByText('No tenés permiso para dar de alta')).toBeTruthy()
    expect(screen.queryByText('Paso 1 de 4')).toBeNull()
  })
})
