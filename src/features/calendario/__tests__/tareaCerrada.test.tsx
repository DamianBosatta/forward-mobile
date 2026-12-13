import React from 'react'
import { render, screen, within } from '@testing-library/react-native'
import { useColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import type { EventoCalendario } from '@/libs/api-client/calendario'
import { GrillaMensual } from '../GrillaMensual'
import { ListaDeEventos } from '../ListaDeEventos'
import { TarjetaDeEvento } from '../TarjetaDeEvento'
import { agruparPorDia, resumenDeEvento } from '../resumen'
import { mesDe } from '../semana'

const base = { origen: 'Manual', tipo: 'Manual', estado: 'Pendiente', esFinanciero: false, fecha: '2026-12-14', tipoTarea: 'General' }
const ev = (n: string, titulo: string, estadoTarea: string, extra: object = {}) =>
  ({ ...base, origenId: n, clave: `evento:${n}`, titulo, estadoTarea, ...extra }) as unknown as EventoCalendario

const ABIERTA = ev('1', 'Zeta abierta', 'Pendiente')
const HECHA = ev('2', 'Alfa hecha', 'Hecha')
const CANCELADA = ev('3', 'Beta cancelada', 'Cancelada')
const EN_CURSO = ev('4', 'Mu en curso', 'EnCurso')

let colores: ReturnType<typeof useColors>
function LeerColores() {
  colores = useColors()
  return null
}

describe('una tarea cerrada (Hecha o Cancelada) en el calendario', () => {
  it('el resumen la marca cerrada y tachada; solo la Hecha lleva check; la abierta no', () => {
    expect(resumenDeEvento(HECHA)).toMatchObject({ cerrada: true, tachado: true, conCheck: true, estado: 'Hecha', tono: 'textSecondary' })
    expect(resumenDeEvento(CANCELADA)).toMatchObject({ cerrada: true, tachado: true, conCheck: false, estado: 'Cancelada' })
    expect(resumenDeEvento(ABIERTA)).toMatchObject({ cerrada: false, tachado: false, conCheck: false })
    expect(resumenDeEvento(EN_CURSO)).toMatchObject({ cerrada: false, tachado: false })
  })

  it('una abierta vencida sigue abierta', () => {
    expect(resumenDeEvento(ev('5', 'Vieja', 'Pendiente', { estado: 'Vencido' }))).toMatchObject({ cerrada: false, estado: 'Vencido' })
  })

  it('en cada día las cerradas van al final, y entre iguales por título', () => {
    const dia = agruparPorDia([HECHA, ABIERTA, CANCELADA, EN_CURSO]).get('2026-12-14')!
    expect(dia.map((e) => e.titulo)).toEqual(['Mu en curso', 'Zeta abierta', 'Alfa hecha', 'Beta cancelada'])
  })
})

describe.each(TEMAS)('tarea cerrada, pintada (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  it('la tarjeta de la semana: fondo surfaceAlt, título tachado en textSecondary sin bajar la opacidad, "Hecha"', () => {
    render(<><LeerColores /><TarjetaDeEvento evento={HECHA} onPress={jest.fn()} /></>)
    const tarjeta = screen.getByRole('button', { name: 'Alfa hecha, Hecha' })
    expect(estilo(tarjeta).backgroundColor).toBe(colores.surfaceAlt)
    const titulo = screen.getByText('Alfa hecha')
    expect(estilo(titulo)).toMatchObject({ color: colores.textSecondary, textDecorationLine: 'line-through' })
    expect(estilo(titulo).opacity).toBeUndefined()
    expect(screen.getByText('Hecha')).toBeTruthy()
    expect(screen.getByTestId('check-hecha')).toBeTruthy()
  })

  it('la cancelada: mismo fondo y tachado, "Cancelada" sin check', () => {
    render(<><LeerColores /><TarjetaDeEvento evento={CANCELADA} onPress={jest.fn()} /></>)
    expect(estilo(screen.getByRole('button', { name: 'Beta cancelada, Cancelada' })).backgroundColor).toBe(colores.surfaceAlt)
    expect(estilo(screen.getByText('Beta cancelada')).textDecorationLine).toBe('line-through')
    expect(screen.queryByTestId('check-hecha')).toBeNull()
  })

  it('la abierta sigue con fondo surface, sin tachar y sin check', () => {
    render(<><LeerColores /><TarjetaDeEvento evento={ABIERTA} onPress={jest.fn()} /></>)
    expect(estilo(screen.getByRole('button', { name: 'Zeta abierta, Pendiente' })).backgroundColor).toBe(colores.surface)
    expect(estilo(screen.getByText('Zeta abierta')).textDecorationLine).toBe('none')
    expect(screen.queryByTestId('check-hecha')).toBeNull()
  })

  it('la lista del día y la agenda: cerradas al final, apagadas y con "Hecha"', () => {
    const porDia = agruparPorDia([HECHA, ABIERTA, CANCELADA])
    render(<><LeerColores /><ListaDeEventos dias={['2026-12-14']} hoy="2026-12-14" porDia={porDia} onAbrir={jest.fn()} etiqueta="Agenda" /></>)
    const filas = within(screen.getByTestId('dia-2026-12-14')).getAllByRole('button').map((b) => b.props.accessibilityLabel)
    expect(filas).toEqual(['Zeta abierta, Pendiente', 'Alfa hecha, Hecha', 'Beta cancelada, Cancelada'])
    expect(estilo(screen.getByRole('button', { name: 'Alfa hecha, Hecha' })).backgroundColor).toBe(colores.surfaceAlt)
    expect(screen.getAllByTestId('check-hecha')).toHaveLength(1)
  })

  it('la grilla del mes: la marca de una cerrada es gris (no verde) y va después de las abiertas', () => {
    const porDia = agruparPorDia([HECHA, ABIERTA])
    render(<><LeerColores /><GrillaMensual mes={mesDe(Date.parse('2026-12-14T15:00:00Z'))} hoy="2026-12-14" porDia={porDia} onElegirDia={jest.fn()} entregas={null} /></>)
    const marcas = screen.getAllByTestId('marca').map((m) => estilo(m).backgroundColor)
    expect(marcas).toEqual([colores.warning, colores.textSecondary])
  })
})
