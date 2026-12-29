/** Descartar una acción de la cola se confirma en la ventana de la app (inventario, fila 9). */
import React from 'react'
import { Alert } from 'react-native'
import { act, fireEvent, render, screen, within } from '@testing-library/react-native'
import { AnfitrionDeAvisos, atrasDeAndroid, botonesDelAviso, enPlataforma, pasarPausa, tocarBoton, ventana } from '@/core/avisos/testing/avisosEnPrueba'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { cambiarEstado, encolarAccion, leerCola, quitarDeCola, type DatosAccion } from '../cola/colaConsola'
import { ColaConsola } from '../cola/PildoraColaConsola'
import { useColaConsola } from '../cola/useColaConsola'

const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  api: { post: (url: string, body?: unknown) => mockPost(url, body) },
}))

const USUARIO = 'u1'
const TITULO = '¿Descartar esta acción?'
const MENSAJE = 'Se borra solo de este teléfono: entrega y cobro de Almacén Don Pepe. Si el servidor no la tiene, no queda registrada; avisale a la oficina.'
const entrega = {
  tipo: 'entrega', clave: 'k-1', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Almacén Don Pepe',
  cuerpo: { claveIdempotencia: 'k-1', nombreReceptor: 'Marta' }, cobrado: 160000, conDevolucion: false,
} as DatosAccion

/** Como en la consola: la lista lee la cola del usuario logueado. */
function Pantalla() {
  const { items } = useColaConsola()
  return <ColaConsola acciones={items} />
}

/** Abre la lista y toca Descartar en cada acción para revisar, sin que nada se redibuje entre un toque y otro. */
function pedirDescarte(cuantas = 1, orden?: readonly number[]) {
  render(<AnfitrionDeAvisos><Pantalla /></AnfitrionDeAvisos>)
  fireEvent.press(screen.getByLabelText('Ver las acciones esperando señal'))
  const hoja = screen.getByLabelText('Acciones esperando señal')
  const filas = within(hoja).getAllByRole('button', { name: 'Descartar entrega y cobro de Almacén Don Pepe' })
  expect(filas).toHaveLength(cuantas)
  act(() => { for (const fila of orden ? orden.map((i) => filas[i]) : filas) fireEvent.press(fila) })
}
const claves = () => leerCola(USUARIO).map((a) => a.clave)

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  mockPost.mockReset()
  useAuthStore.setState({ user: { id: USUARIO } } as never)
  for (const a of leerCola(USUARIO)) quitarDeCola(USUARIO, a.clave)
  encolarAccion(USUARIO, entrega, 1000)
  cambiarEstado(USUARIO, 'k-1', { tipo: 'revisar', mensaje: 'La conexión tardó demasiado.' })
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('descartar una acción en Android', () => {
  enPlataforma('android')

  it('confirma en la ventana de la app, con la lista todavía abierta', () => {
    pedirDescarte()
    expect(ventana().getByText(TITULO)).toBeTruthy()
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Cancelar'])
    expect(claves()).toEqual(['k-1'])
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it('«Descartar» la saca solo del teléfono', () => {
    pedirDescarte()
    tocarBoton('Descartar')
    pasarPausa()
    expect(claves()).toEqual([])
    expect(mockPost).not.toHaveBeenCalled()
    expect(botonesDelAviso()).toEqual([])
  })

  it('«Cancelar» no saca nada', () => {
    pedirDescarte()
    tocarBoton('Cancelar')
    pasarPausa()
    expect(claves()).toEqual(['k-1'])
    expect(botonesDelAviso()).toEqual([])
  })

  it('el atrás de Android no la cierra ni descarta', () => {
    pedirDescarte()
    atrasDeAndroid()
    pasarPausa()
    expect(botonesDelAviso()).toEqual(['Descartar', 'Cancelar'])
    expect(claves()).toEqual(['k-1'])
  })

  it('dos acciones con el mismo texto tocadas seguidas: una sola ventana, y descarta la última tocada', () => {
    encolarAccion(USUARIO, { ...entrega, clave: 'k-2', paradaId: 'p2', cobrado: 5000, cuerpo: { claveIdempotencia: 'k-2', nombreReceptor: 'Luis' } } as DatosAccion, 2000)
    cambiarEstado(USUARIO, 'k-2', { tipo: 'revisar', mensaje: 'La conexión tardó demasiado.' })
    expect(claves()).toEqual(['k-1', 'k-2'])
    pedirDescarte(2)
    expect(ventana().getAllByText(TITULO)).toHaveLength(1)
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    tocarBoton('Descartar')
    pasarPausa()
    expect(claves()).toEqual(['k-1'])
    expect(botonesDelAviso()).toEqual([])
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it.each([
    ['1, 2', [0, 1], 'k-1'],
    ['2, 1', [1, 0], 'k-2'],
  ] as const)('tocadas %s: saca solo la última y la otra se puede volver a pedir', (_orden, orden, queda) => {
    encolarAccion(USUARIO, { ...entrega, clave: 'k-2', paradaId: 'p2', cobrado: 5000, cuerpo: { claveIdempotencia: 'k-2', nombreReceptor: 'Luis' } } as DatosAccion, 2000)
    cambiarEstado(USUARIO, 'k-2', { tipo: 'revisar', mensaje: 'La conexión tardó demasiado.' })
    expect(claves()).toEqual(['k-1', 'k-2'])
    pedirDescarte(2, orden)
    expect(ventana().getAllByText(TITULO)).toHaveLength(1)
    expect(ventana().getByText(MENSAJE)).toBeTruthy()
    tocarBoton('Descartar')
    pasarPausa()
    expect(claves()).toEqual([queda])
    expect(botonesDelAviso()).toEqual([])
    fireEvent.press(screen.getByRole('button', { name: 'Descartar entrega y cobro de Almacén Don Pepe' }))
    tocarBoton('Descartar')
    pasarPausa()
    expect(claves()).toEqual([])
    expect(mockPost).not.toHaveBeenCalled()
  })
})

describe('descartar una acción en iPhone', () => {
  enPlataforma('ios')

  it('usa el aviso nativo con los mismos argumentos, sin ventana de la app', () => {
    pedirDescarte()
    expect((Alert.alert as jest.Mock).mock.calls).toEqual([[TITULO, MENSAJE, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: expect.any(Function) },
    ]]])
    expect(botonesDelAviso()).toEqual([])
  })
})
