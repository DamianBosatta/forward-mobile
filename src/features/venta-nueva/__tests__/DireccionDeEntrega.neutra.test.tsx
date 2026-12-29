import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { conTema, estilo, TEMAS } from '@/core/ui/fw/__testing__/tema'
import type { DireccionEntrega } from '@/libs/api-client/direcciones-entrega'
import type { DireccionEntregaVenta } from '../hooks/useDireccionEntregaVenta'
import { DireccionDeEntrega } from '../components/DireccionDeEntrega'

const UNA = { id: 'd1', nombre: 'Local centro', direccion: 'Güemes 3480', localidad: 'Mar del Plata', esPrincipal: true } as DireccionEntrega
const OTRA = { id: 'd2', nombre: 'Depósito', direccion: 'Ruta 2 km 400', localidad: 'Santa Clara', esPrincipal: false } as DireccionEntrega
const dir = { lista: [UNA, OTRA], cargando: false, error: false, id: 'd1', elegida: UNA, elegir: jest.fn(), guardadaInactiva: false, agregar: jest.fn(), agregando: false, errorAlAgregar: null, limpiarErrorAlAgregar: jest.fn() } as unknown as DireccionEntregaVenta

describe.each(TEMAS)('DireccionDeEntrega, neutral look (%s)', (tema) => {
  beforeEach(() => conTema(tema))
  const c = themeColors[tema]

  it('chosen address: 2 pt outline, radius 12, 56 pt, fill kept', () => {
    render(<DireccionDeEntrega dir={dir} />)
    const base = { borderWidth: 2, borderRadius: radii.contorno, backgroundColor: c.surface2, minHeight: 56 }
    expect(estilo(screen.getByRole('radio', { name: /Güemes 3480/ }))).toMatchObject({ ...base, borderColor: c.text })
    expect(estilo(screen.getByRole('radio', { name: /Ruta 2 km 400/ }))).toMatchObject({ ...base, borderColor: 'transparent' })
  })
})
