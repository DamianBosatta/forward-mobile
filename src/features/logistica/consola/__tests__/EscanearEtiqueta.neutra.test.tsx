import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii, themeColors } from '@/libs/theme'
import { cajaDe, conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { EscanearEtiqueta } from '../EscanearEtiqueta'

jest.mock('expo-camera', () => require('@/features/logistica/__testing__/camara').expoCameraSimulada)

describe.each(TEMAS)('estética neutra: escanear etiqueta (%s)', (modo) => {
  it('la lista de piezas es una tarjeta plana', async () => {
    conTema(modo)
    await render(<EscanearEtiqueta visible etiquetas={['A1']} marcadas={new Set()} onLeida={jest.fn()} onCerrar={jest.fn()} />)
    // La primera caja con radio que rodea al rótulo de la pieza es la tarjeta.
    const s = cajaDe(screen.getByText(/A1/))!
    expect(s).toMatchObject({ borderRadius: radii.tarjetaPlana, backgroundColor: themeColors[modo].surface })
    expect([s.borderWidth ?? 0, s.elevation ?? 0]).toEqual([0, 0])
  })
})
