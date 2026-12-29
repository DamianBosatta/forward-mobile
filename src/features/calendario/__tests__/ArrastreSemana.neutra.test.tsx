import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { cajaDe, conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { TarjetaArrastrable, TarjetaLevantada, type Arrastre } from '../ArrastreSemana'

jest.mock('../TarjetaDeEvento', () => ({ TarjetaDeEvento: () => null }))

const EVENTO = { clave: 'e1', tipo: 'Manual', estado: 'Pendiente', fecha: '2026-10-09', hora: null, titulo: 'Llamar', puedeMover: false } as never
const arrastre = (extra: Record<string, unknown>) =>
  ({ motivo: null, levantado: null, y: { value: 0 }, hoy: '2026-10-09', cerrarMotivo: jest.fn(), mostrarMotivo: jest.fn(), ...extra }) as unknown as Arrastre

describe.each(TEMAS)('estética neutra: arrastre de la semana (%s)', (modo) => {
  const c = themeColors[modo]
  beforeEach(() => conTema(modo))

  it('el aviso de por qué no se mueve es una tarjeta plana', async () => {
    await render(<TarjetaArrastrable evento={EVENTO} arrastre={arrastre({ motivo: { clave: 'e1', texto: 'No se mueve' } })} onAbrir={jest.fn()} onReprogramar={jest.fn()} />)
    const s = cajaDe(screen.getByText('No se mueve'))!
    // La caja del aviso, no el botón que lo cierra (no tiene radio).
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: c.surface })
    expect([s.borderWidth ?? 0, s.elevation ?? 0]).toEqual([0, 0])
  })

  it('la copia levantada usa el radio de tarjeta y conserva la sombra: flota', async () => {
    await render(<TarjetaLevantada arrastre={arrastre({ levantado: { evento: EVENTO, destino: null } })} />)
    const s = estilo(screen.getByTestId('tarjeta-levantada', { includeHiddenElements: true }))
    expect(s.borderRadius).toBe(radii.tarjetaPlana)
    expect(s.elevation).toBeGreaterThan(0)
  })
})
