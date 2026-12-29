import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { ElegirComprobantes } from '../components/ElegirComprobantes'

jest.mock('../api/cobros', () => ({
  useDocumentosPendientes: () => ({ isLoading: false, error: null, data: [
    { documentoId: 'd1', tipo: 'Venta', numero: 1, fecha: '2026-10-01T12:00:00Z', total: 100, saldoPendiente: 100 },
    { documentoId: 'd2', tipo: 'Venta', numero: 2, fecha: '2026-10-02T12:00:00Z', total: 200, saldoPendiente: 200 },
  ] }),
}))

describe.each(TEMAS)('ElegirComprobantes, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('chosen row: 2 pt outline; all rows radius 12, 56 pt, card fill', () => {
    render(<ElegirComprobantes socioId="s1" valor={{ d1: '100' }} onCambio={jest.fn()} />)
    const filas = screen.getAllByRole('checkbox')
    const base = { borderWidth: 2, borderRadius: radii.contorno, backgroundColor: c.surface, minHeight: 56 }
    expect(estilo(filas[0])).toMatchObject({ ...base, borderColor: c.text })
    expect(estilo(filas[1])).toMatchObject({ ...base, borderColor: 'transparent' })
  })
})
