import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { CircleCheck, FileText } from 'lucide-react-native'
import { BORDE_ELEGIDO, radii, themeColors, useThemeStore } from '@/libs/theme'
import { BottomSheet, DocumentCard, Field, FilaDeAccion, FiltroChip, Notice, OptionCard, Stepper, StatusChip, TopBar } from '..'
import { CalendarioAvisosTabs } from '../CalendarioAvisosTabs'

jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ isLarge: false }) }))

const estilo = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>

describe.each(['light', 'dark'] as const)('piezas compartidas en dirección C (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('Field: borde visible en reposo, y el foco engrosa sin mover el texto', () => {
    render(<Field label="Nombre" value="Ana" onChangeText={jest.fn()} />)
    const campo = () => estilo(screen.getByLabelText('Nombre'))
    const reposo = campo()
    expect(reposo).toMatchObject({ borderWidth: 1, borderColor: c.borderStrong, borderRadius: radii.campo, backgroundColor: c.surface, height: 56 })
    fireEvent(screen.getByLabelText('Nombre'), 'focus')
    const foco = campo()
    expect(foco).toMatchObject({ borderWidth: 2, borderColor: c.text, height: 56 })
    for (const lado of ['paddingLeft', 'paddingRight'] as const) {
      expect((foco[lado] as number) + 2).toBe((reposo[lado] as number) + 1)
    }
  })

  it('Stepper: la cantidad que se escribe tiene borde visible en reposo', () => {
    render(<Stepper value={2} max={10} nombre="azúcar" onChange={jest.fn()} />)
    expect(estilo(screen.getByDisplayValue('2'))).toMatchObject({ borderWidth: 1, borderColor: c.borderStrong })
  })

  it.each(['exito', 'advertencia', 'peligro', 'info'] as const)('Notice %s: relleno suave, borde del estado, ícono del estado y texto', (tono) => {
    render(<Notice tone={tono} testID="aviso">Mensaje</Notice>)
    const a = c.aviso[tono]
    expect(estilo(screen.getByTestId('aviso'))).toMatchObject({ backgroundColor: a.fondo, borderColor: a.borde, borderWidth: 1, borderRadius: radii.aviso })
    expect(estilo(screen.getByText('Mensaje')).color).toBe(a.texto)
  })

  it('Notice de éxito: el ícono va en el color del estado', () => {
    render(<Notice tone="exito">Mensaje</Notice>)
    expect(screen.UNSAFE_getByType(CircleCheck).props.color).toBe(c.aviso.exito.icono)
  })

  it.each([false, true])('StatusChip: relleno suave con texto del estado, sin lima (sobreTeal=%s)', (sobreTeal) => {
    render(<StatusChip estado="entregado" sobreTeal={sobreTeal} />)
    expect(estilo(screen.getByLabelText('Estado: Entregado'))).toMatchObject({ backgroundColor: c.chip.entregado.bg, borderRadius: radii.estado })
    expect(estilo(screen.getByText('Entregado')).color).toBe(c.chip.entregado.text)
  })

  it('CalendarioAvisosTabs: la vista elegida usa la marca de elegido y la insignia va en tinta', () => {
    render(<CalendarioAvisosTabs actual="avisos" sinLeer={3} onElegir={() => {}} />)
    const avisos = screen.getByRole('tab', { name: 'Avisos (3)' })
    expect(estilo(avisos)).toMatchObject({ backgroundColor: c.brandSoft, borderColor: c.brand, borderWidth: BORDE_ELEGIDO })
    expect(estilo(screen.getByRole('tab', { name: 'Calendario' }))).toMatchObject({ backgroundColor: 'transparent', borderColor: 'transparent', borderWidth: BORDE_ELEGIDO })
    expect(estilo(screen.getByText('Avisos')).color).toBe(c.brandInk)
    expect(estilo(screen.getByText('3')).color).toBe(c.surface)
  })

  it('las tarjetas llevan contorno fino', () => {
    render(
      <>
        <DocumentCard numero="1" vendedor="Ana" direccion="Calle 1" hora="10:00" importe={10} chip={null} onPress={jest.fn()} />
        <FilaDeAccion icon={FileText} title="Exportar" onPress={jest.fn()} />
        <OptionCard label="Retiro" selected={false} onPress={jest.fn()} />
      </>,
    )
    for (const el of screen.getAllByRole('button')) expect(estilo(el)).toMatchObject({ borderWidth: 1, borderColor: c.border })
    expect(estilo(screen.getByRole('radio'))).toMatchObject({ borderColor: c.border, borderWidth: BORDE_ELEGIDO })
  })

  it('FiltroChip sin elegir: ficha blanca con contorno fino, del mismo grosor que elegida', () => {
    render(<FiltroChip label="Hoy" activo={false} onPress={jest.fn()} />)
    expect(estilo(screen.getByRole('button', { name: 'Hoy' }))).toMatchObject({ backgroundColor: c.surface, borderColor: c.border, borderWidth: BORDE_ELEGIDO })
  })

  it('BottomSheet: radio de hoja y manija visible', () => {
    render(<BottomSheet visible onClose={jest.fn()} accessibilityLabel="Hoja">{null}</BottomSheet>)
    expect(estilo(screen.getByTestId('hoja-manija')).backgroundColor).toBe(c.surface3)
    expect(estilo(screen.getByLabelText('Hoja'))).toMatchObject({ borderTopLeftRadius: radii.hoja })
  })
})

describe.each(['light', 'dark'] as const)('TopBar en dirección C (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => useThemeStore.setState({ mode: modo }))

  it('el botón de la barra es un cuadro redondeado con contorno fino', () => {
    render(<TopBar title="Ventas" leading={{ kind: 'atras', onPress: jest.fn() }} />)
    expect(estilo(screen.getByRole('button', { name: 'Volver' }))).toMatchObject({ borderRadius: radii.iconoBoton, borderWidth: 1, borderColor: c.border })
  })
})
