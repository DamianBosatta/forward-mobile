import React from 'react'
import { StyleSheet, View } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { themeColors } from '@/libs/theme'
import type { ParadaDto } from '@/libs/api-client/types'
import { CamaraChofer } from '../CamaraChofer'
import { CobroEnEntrega } from '../CobroEnEntrega'
import { DevolucionEnviada } from '../DevolucionEnEntrega'
import { ContadorCobro } from '../ContadorCobro'
import { FirmarRemito } from '../FirmarRemito'
import { FotoEntrega } from '../FotoEntrega'
import { LlegueParada } from '../LlegueParada'

jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [{ granted: true }, jest.fn()] }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))

const parada = { id: 'p1', orden: 1, ventaId: 'v', clienteNombre: 'Abel', direccion: 'Calle 1 123', telefono: '1', cantidadBultos: 1, montoTotal: 100, latitud: 0, longitud: 0, estado: 1 } as unknown as ParadaDto

const color = (texto: string) => estilo(screen.getByText(texto)).color

describe.each(TEMAS)('consola del chofer, dirección C (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  it('"Cobrado" y "Falta" son bloques neutros, y "Falta" tiene más presencia', () => {
    render(<ContadorCobro cobrado={10} falta={20} />)
    const [cobrado, falta] = ['Cobrado', 'Falta'].map((t) => StyleSheet.flatten(screen.getByText(t).parent!.parent!.props.style))
    expect(cobrado).toMatchObject({ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border })
    expect(falta).toMatchObject({ backgroundColor: c.surface, borderWidth: 2, borderColor: c.borderStrong })
    expect(color('Cobrado')).toBe(c.textSecondary)
    expect(color('Falta')).toBe(c.text)
  })

  it('"Firmar" es una tarjeta del verde de los botones con su letra', () => {
    render(<FirmarRemito obligatoria url={null} onUrl={jest.fn()} onSubiendo={jest.fn()} />)
    expect(estilo(screen.getByLabelText('Firmar')).backgroundColor).toBe(c.primaryBg)
    expect(color('Firmar')).toBe(c.primaryFg)
    expect(color('Tocá para sacar la foto')).toBe(c.primaryBg)
  })

  it('"Seguir con el cobro" es una acción: botón del verde de los botones, no el de "hecho"', () => {
    render(<DevolucionEnviada onSeguir={jest.fn()} />)
    expect(estilo(screen.getByRole('button', { name: 'Seguir con el cobro' })).backgroundColor).toBe(c.primaryBg)
  })

  it('el remito firmado va en verde de éxito', () => {
    render(<FirmarRemito obligatoria url="https://x/r.jpg" onUrl={jest.fn()} onSubiendo={jest.fn()} />)
    expect(estilo(screen.getByLabelText('Volver a sacar la foto del remito firmado')).backgroundColor).toBe(c.chip.entregado.bg)
    expect(color('Remito firmado')).toBe(c.chip.entregado.text)
  })

  it('la foto lista se escribe en color de éxito', () => {
    render(<FotoEntrega titulo="Foto del lugar" url="https://x/f.jpg" onUrl={jest.fn()} onSubiendo={jest.fn()} que="del lugar" />)
    expect(color('Lista')).toBe(c.chip.entregado.text)
  })

  it('"No paga" lleva contorno y texto rojos, sin relleno', () => {
    render(<CobroEnEntrega medios={[]} mediosError={false} lineas={[]} onLineas={jest.fn()} onSubiendo={jest.fn()} aCobrar={100} onNoPaga={jest.fn()} elegirAlEntrar />)
    const boton = estilo(screen.getByLabelText('No paga'))
    expect(boton).toMatchObject({ backgroundColor: c.surface, borderWidth: 2, borderColor: c.chip.anulado.text })
    expect(color('No paga')).toBe(c.chip.anulado.text)
  })

  it('la pieza tildada queda en fondo neutro: la marca la dan la casilla y el tilde', () => {
    render(<LlegueParada parada={parada} onVolver={jest.fn()} onEntregueTodo={jest.fn()} onNoPudeEntregar={jest.fn()} />)
    const [pieza] = screen.getAllByRole('checkbox')
    fireEvent.press(pieza)
    const marcada = screen.getAllByRole('checkbox')[0]
    expect(marcada.props.accessibilityState).toEqual({ checked: true })
    expect(estilo(marcada).backgroundColor).toBe(c.surface)
  })

  it('el marco guía de la cámara es claro en los dos temas', () => {
    render(<CamaraChofer visible titulo="Foto del remito" onCerrar={jest.fn()} onFoto={jest.fn()} />)
    const marco = screen.UNSAFE_getAllByType(View).find((v) => StyleSheet.flatten(v.props.style)?.borderWidth === 3)!
    expect(StyleSheet.flatten(marco.props.style).borderColor).toBe(c.onPanelOscuroStrong)
  })
})
