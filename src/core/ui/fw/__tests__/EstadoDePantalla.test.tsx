/**
 * Bloque 12, T13b (lienzo R16): los tres estados de pantalla (lista vacía, sin conexión con el
 * servidor y sin permiso) se ven igual en toda la app.
 */
import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import { EstadoDePantalla, textoSinConexion } from '../EstadoDePantalla'

// 11:12 UTC = 08:12 en Argentina.
const GUARDADO = Date.UTC(2026, 9, 22, 11, 12)
const ahoraEs = (ms: number) => jest.spyOn(Date, 'now').mockReturnValue(ms)

describe('EstadoDePantalla', () => {
  afterEach(() => jest.restoreAllMocks())

  it('lista vacía: dice qué pasa, qué va a aparecer y ofrece la acción', async () => {
    const accion = jest.fn()
    render(
      <EstadoDePantalla
        tipo="vacio"
        titulo="Todavía no vendiste hoy"
        texto="Cuando cargues una venta, aparece acá agrupada por día."
        accion={{ label: 'Nueva venta', onPress: accion }}
      />,
    )
    expect(screen.getByRole('header', { name: 'Todavía no vendiste hoy' })).toBeTruthy()
    expect(screen.getByText('Cuando cargues una venta, aparece acá agrupada por día.')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Nueva venta' }))
    expect(accion).toHaveBeenCalledTimes(1)
  })

  it('sin conexión: dice a qué hora (de Argentina) guardó el teléfono lo que se muestra', () => {
    ahoraEs(GUARDADO + 60_000)
    render(<EstadoDePantalla tipo="sinConexion" titulo="No pudimos cargar los clientes" guardadoA={GUARDADO} />)
    expect(screen.getByText('Parece que no hay señal. Mostramos lo último que guardó el teléfono a las 08:12.')).toBeTruthy()
  })

  it('sin conexión y sin nada guardado no inventa una hora', () => {
    render(<EstadoDePantalla tipo="sinConexion" titulo="No pudimos cargar los clientes" />)
    expect(screen.getByText('Parece que no hay señal. Probá de nuevo en un rato.')).toBeTruthy()
  })

  it('sin permiso: nombra la sección y dice a quién pedirlo', () => {
    render(<EstadoDePantalla tipo="sinPermiso" titulo="No tenés acceso a Compras" />)
    expect(screen.getByRole('header', { name: 'No tenés acceso a Compras' })).toBeTruthy()
    expect(screen.getByText('Si lo necesitás, pedíselo a quien administra los usuarios en la web.')).toBeTruthy()
  })

  it('un texto propio reemplaza al de siempre', () => {
    render(<EstadoDePantalla tipo="sinPermiso" titulo="No tenés acceso" texto="Hablalo con gestión." />)
    expect(screen.getByText('Hablalo con gestión.')).toBeTruthy()
    expect(screen.queryByText(/administra los usuarios/)).toBeNull()
  })

  it('textoSinConexion es la misma frase de la pantalla, para un aviso sobre lo guardado', () => {
    ahoraEs(GUARDADO + 60_000)
    expect(textoSinConexion(GUARDADO)).toBe('Parece que no hay señal. Mostramos lo último que guardó el teléfono a las 08:12.')
    expect(textoSinConexion()).toBe('Parece que no hay señal. Probá de nuevo en un rato.')
    // react-query usa 0 cuando nunca guardó nada: tampoco se inventa la hora.
    expect(textoSinConexion(0)).toBe('Parece que no hay señal. Probá de nuevo en un rato.')
  })

  it('lo guardado otro día hábil dice también el día', () => {
    // 22:30 de ayer en Argentina ya es el 23 en UTC: manda el calendario argentino (X9).
    const anoche = Date.UTC(2026, 9, 23, 1, 30)
    ahoraEs(Date.UTC(2026, 9, 23, 11, 0))
    expect(textoSinConexion(anoche)).toBe('Parece que no hay señal. Mostramos lo último que guardó el teléfono el 22 oct a las 22:30.')
    // El mismo instante visto a las 23:50 de ese día sigue siendo de hoy: solo la hora.
    ahoraEs(Date.UTC(2026, 9, 23, 2, 50))
    expect(textoSinConexion(anoche)).toBe('Parece que no hay señal. Mostramos lo último que guardó el teléfono a las 22:30.')
  })
})
