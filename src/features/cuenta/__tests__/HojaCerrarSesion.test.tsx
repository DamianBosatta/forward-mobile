import React from 'react'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { storage } from '@/core/utils/storage'
import { encolarPosiciones } from '@/features/logistica/gps/colaPosiciones'
import { encolarAccion } from '@/features/logistica/cola/colaConsola'
import { colaPuntos } from '@/features/jornada/lib/colaPuntos'
import { cambiarJornada } from '@/features/jornada/lib/estadoJornada'
import { cambiarEstado, encolarVenta } from '@/features/venta-sin-senal/lib/cola'
import { HojaCerrarSesion } from '../components/HojaCerrarSesion'

jest.mock('@/core/api/client', () => ({ API_URL: 'http://api.test', api: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }))

const alCerrar = jest.fn()
const hoja = (visible = true) => <HojaCerrarSesion visible={visible} onCancelar={jest.fn()} onConfirmar={alCerrar} />
const boton = () => screen.getByTestId('confirmar-cerrar-sesion')
const casilla = () => screen.getByRole('checkbox', { name: 'Entiendo, cerrar igual' })

const venta = (usuarioId: string) => encolarVenta(usuarioId, {
  alta: {
    clienteId: 'c1', depositoId: 'd1', tipoOperacion: 2, metodoEntrega: 1, entregaInmediata: false, descuentoGeneral: 0,
    items: [{ productoId: 'p1', cantidad: 1, descuentoPorcentaje: 0 }], claveIdempotencia: 'mobile-k1',
  },
  cliente: { direccion: 'Alem 3669' },
  visto: { total: 100, precios: { p1: 100 } },
})
const posicion = { hojaDeRutaId: 'h1', registradaEn: '2026-12-21T10:00:00Z', latitud: -34, longitud: -58 }

beforeEach(() => {
  alCerrar.mockReset()
  storage.clearAll()
  useAuthStore.setState({ user: { id: 'u1', permissions: [] } as never })
})

describe('cerrar sesión con envíos pendientes (MF-03)', () => {
  it('sin nada pendiente queda como siempre: sin aviso ni casilla', async () => {
    venta('otro')
    render(hoja())
    expect(screen.queryByTestId('sin-mandar')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    await userEvent.press(boton())
    expect(alCerrar).toHaveBeenCalledTimes(1)
  })

  it('con uno lo dice y no cierra hasta confirmarlo', async () => {
    venta('u1')
    render(hoja())
    expect(screen.getByText('1 envío sin mandar')).toBeTruthy()
    expect(screen.getByTestId('sin-mandar')).toHaveTextContent(/1 venta\./)
    expect(screen.getByTestId('sin-mandar')).toHaveTextContent(/quedan en este teléfono/)
    await userEvent.press(boton())
    expect(alCerrar).not.toHaveBeenCalled()
    await userEvent.press(casilla())
    await userEvent.press(boton())
    expect(alCerrar).toHaveBeenCalledTimes(1)
  })

  it('con varios suma ventas, reparto y jornada, y cuenta las ubicaciones aparte', () => {
    venta('u1')
    encolarAccion('u1', { tipo: 'llegada', clave: 'k', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Alem', cuerpo: { paradaIds: ['p1'], llegoEn: '2026-12-21T10:00:00Z' } })
    cambiarJornada('u1', (e) => ({ ...e, pendientes: [{ tipo: 'cerrar', id: 'j1', cerradaEn: '2026-12-21T10:00:00Z' }, { tipo: 'visto', id: 'j0' }] }))
    encolarPosiciones('u1', [posicion])
    colaPuntos.encolar('u1', [{ jornadaId: 'j1', registradaEn: '2026-12-21T10:00:00Z', latitud: -34, longitud: -58 }])
    render(hoja())
    expect(screen.getByText('3 envíos sin mandar')).toBeTruthy()
    expect(screen.getByTestId('sin-mandar')).toHaveTextContent(/1 venta, 1 del reparto, 1 de la jornada y 2 ubicaciones\./)
  })

  it('solo ubicaciones también se avisa y se confirma', async () => {
    encolarPosiciones('u1', [posicion])
    render(hoja())
    expect(screen.getByText('1 ubicación sin mandar')).toBeTruthy()
    await userEvent.press(boton())
    expect(alCerrar).not.toHaveBeenCalled()
  })

  it('avisa que lo que está para revisar no sale solo', () => {
    cambiarEstado('u1', venta('u1').clave, { tipo: 'revisar', mensaje: 'No' })
    render(hoja())
    expect(screen.getByText('1 envío sin mandar')).toBeTruthy()
    expect(screen.getByTestId('sin-mandar')).toHaveTextContent(/Lo que está para revisar no sale solo/)
  })

  it.each([
    { tipo: 'enviada', ventaId: 'v1', codigo: null, estado: null },
    { tipo: 'enBorradores', ventaId: 'v1', totalServidor: null },
  ] as const)('una venta $tipo ya llegó al servidor: no cuenta', (estado) => {
    cambiarEstado('u1', venta('u1').clave, estado)
    render(hoja())
    expect(screen.queryByTestId('sin-mandar')).toBeNull()
  })

  it('al volver a abrir la hoja hay que confirmar de nuevo', async () => {
    venta('u1')
    const { rerender } = render(hoja())
    await userEvent.press(casilla())
    act(() => rerender(hoja(false)))
    act(() => rerender(hoja()))
    expect(casilla().props.accessibilityState.checked).toBe(false)
  })
})
