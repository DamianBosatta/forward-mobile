import React, { useState } from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import type { LineaParada } from '@/libs/api-client/logistica'
import { DevolucionEnEntrega } from '../consola/DevolucionEnEntrega'

/** Owner decision (2026-12-13): one quantity per fragrance line at delivery; plain products keep one stepper each. */

const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))

const renglon = (o: Partial<LineaParada> & { ventaDetalleId: string }): LineaParada => ({
  productoId: `prod-${o.ventaDetalleId}`, productoNombre: 'Producto', cantidadVendida: 1, cantidadDevuelta: 0, cantidadDisponible: 1, ...o,
}) as LineaParada

const RENGLONES: LineaParada[] = [
  renglon({ ventaDetalleId: 'd1', productoNombre: 'Aceite 900 ml', cantidadVendida: 6, cantidadDisponible: 6 }),
  renglon({ ventaDetalleId: 'f1', productoNombre: 'Suavizante Lavanda', productoPadreId: 'L1', lineaNombre: 'Suavizante', fraganciaNombre: 'Lavanda', cantidadVendida: 3, cantidadDisponible: 3 }),
  renglon({ ventaDetalleId: 'f2', productoNombre: 'Suavizante Vainilla', productoPadreId: 'L1', lineaNombre: 'Suavizante', fraganciaNombre: 'Vainilla', cantidadVendida: 4, cantidadDisponible: 4 }),
]

/** The screen state lives in the parent, as in ReportarParada: the component only shows and reports. */
function Pantalla({ renglones = RENGLONES, alCambiar }: { renglones?: LineaParada[]; alCambiar?: (v: { sueltos: Record<string, string>; lineas: Record<string, string> }) => void }) {
  const [sueltos, setSueltos] = useState<Record<string, string>>({})
  const [lineas, setLineas] = useState<Record<string, string>>({})
  alCambiar?.({ sueltos, lineas })
  return (
    <DevolucionEnEntrega
      renglones={renglones} cargando={false} conError={false}
      valores={sueltos} onCambio={(id, v) => setSueltos((p) => ({ ...p, [id]: v }))}
      valoresPorLinea={lineas} onCambioPorLinea={(id, v) => setLineas((p) => ({ ...p, [id]: v }))}
      motivo={null} onMotivo={() => {}}
    />
  )
}

describe.each([['light'], ['dark']] as const)('devolución por cantidad (%s)', (tema) => {
  describe.each([['teléfono', 390], ['tablet', 834]] as const)('en %s', (_n, ancho) => {
    beforeEach(() => {
      conTema(tema)
      mockDims.mockReturnValue({ width: ancho, height: 900, scale: 2, fontScale: 1 })
    })

    it('shows one row per fragrance line (labelled with the line name) and none per fragrance', () => {
      render(<Pantalla />)
      expect(screen.getByLabelText('Cantidad de Suavizante: 0')).toBeTruthy()
      expect(screen.queryByText(/Lavanda|Vainilla/)).toBeNull()
      expect(screen.getByText('Línea con fragancias · Pidió 7 · hasta 7')).toBeTruthy()
      expect(screen.getByLabelText('Cantidad de Aceite 900 ml: 0')).toBeTruthy()
    })

    it('caps the line at what the whole line has left, across fragrances', async () => {
      render(<Pantalla />)
      const mas = screen.getByLabelText('Sumar una de Suavizante')
      for (let k = 0; k < 10; k++) await userEvent.press(mas)
      expect(screen.getByLabelText('Cantidad de Suavizante: 7')).toBeTruthy()
    })

    it('reports the line quantity apart from the plain products and counts both in the summary', async () => {
      let ultimo: { sueltos: Record<string, string>; lineas: Record<string, string> } | undefined
      render(<Pantalla alCambiar={(v) => { ultimo = v }} />)
      await userEvent.press(screen.getByLabelText('Sumar una de Suavizante'))
      await userEvent.press(screen.getByLabelText('Sumar una de Suavizante'))
      await userEvent.press(screen.getByLabelText('Sumar una de Aceite 900 ml'))
      expect(ultimo).toEqual({ sueltos: { d1: '1' }, lineas: { L1: '2' } })
      expect(screen.getByText('Devuelve 3 unidades en 2 productos')).toBeTruthy()
    })
  })
})

describe('devolución sin fragancias', () => {
  beforeEach(() => {
    conTema('light')
    mockDims.mockReturnValue({ width: 390, height: 900, scale: 2, fontScale: 1 })
  })

  it('looks as before: one stepper per product and no fragrance explanation', () => {
    render(<Pantalla renglones={[RENGLONES[0]]} />)
    expect(screen.getByLabelText('Cantidad de Aceite 900 ml: 0')).toBeTruthy()
    expect(screen.getByText('Pidió 6 · hasta 6')).toBeTruthy()
    expect(screen.queryByText(/fragancias/)).toBeNull()
  })

  it('the old one-stepper-per-renglon callers still work without the new props', async () => {
    const alCambiar = jest.fn()
    render(<DevolucionEnEntrega renglones={[RENGLONES[0]]} cargando={false} conError={false} valores={{}} onCambio={alCambiar} motivo={null} onMotivo={() => {}} />)
    await userEvent.press(screen.getByLabelText('Sumar una de Aceite 900 ml'))
    expect(alCambiar).toHaveBeenCalledWith('d1', '1')
  })
})
