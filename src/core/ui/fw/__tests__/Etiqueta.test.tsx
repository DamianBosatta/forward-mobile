import React from 'react'
import { Text, View } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { Clock } from 'lucide-react-native'
import { importe, maxFontScale, radii, space, themeColors, typeScale, type ForwardColors } from '@/libs/theme'
import { Etiqueta, type TonoEtiqueta, type VarianteEtiqueta } from '..'
import { TEMAS, conTema, estilo } from '../__testing__/tema'

afterEach(() => conTema('light'))

const TONOS: [TonoEtiqueta, (c: ForwardColors) => { fondo: string; tinta: string }][] = [
  ['neutra', (c) => ({ fondo: c.surfaceAlt, tinta: c.text })],
  ['atencion', (c) => ({ fondo: c.warning, tinta: c.onState })],
  ['marca', (c) => ({ fondo: c.brandSoft, tinta: c.brandInk })],
  ['hecho', (c) => ({ fondo: c.veilInk12, tinta: c.onHecho })],
]

// Cada variante fija su caja y su texto completos: ninguna hereda nada de las otras.
const VARIANTES: [VarianteEtiqueta, object, object][] = [
  ['tarjeta', { flexDirection: 'row', alignItems: 'center', gap: space[1], height: 28, borderRadius: radii.pastilla, paddingHorizontal: space[3] }, typeScale.etiquetaChip],
  ['compacta', { alignSelf: 'flex-start', paddingHorizontal: space[2], paddingVertical: 2, borderRadius: radii.pastilla }, typeScale.etiqueta],
  ['dato', { borderRadius: radii.estado, paddingHorizontal: space[3], paddingVertical: space[1] }, { ...typeScale.filaCompacta, ...importe }],
]

const caja = () => screen.UNSAFE_getByType(View)

describe.each(TEMAS)('Etiqueta (%s)', (tema) => {
  const c = themeColors[tema]
  beforeEach(() => conTema(tema))

  describe.each(VARIANTES)('variante %s', (variante, estiloCaja, estiloTexto) => {
    it.each(TONOS)('tono %s: caja, texto y colores', (tono, colores) => {
      const { fondo, tinta } = colores(c)
      render(<Etiqueta texto="Dato" variante={variante} tono={tono} />)
      expect(estilo(caja())).toEqual({ ...estiloCaja, backgroundColor: fondo })
      expect(estilo(screen.getByText('Dato'))).toEqual({ ...estiloTexto, color: tinta })
      expect(screen.getByText('Dato').props.maxFontSizeMultiplier).toBe(maxFontScale)
    })

    it('sin tono es neutra', () => {
      render(<Etiqueta texto="Dato" variante={variante} />)
      expect(estilo(caja()).backgroundColor).toBe(c.surfaceAlt)
      expect(estilo(screen.getByText('Dato')).color).toBe(c.text)
    })

    it('es un dato, no un estado: no se anuncia ni agrupa', () => {
      render(<Etiqueta texto="Dato" variante={variante} />)
      expect(caja().props.accessible).toBeUndefined()
      expect(caja().props.accessibilityRole).toBeUndefined()
      expect(caja().props.accessibilityLabel).toBeUndefined()
      expect(screen.queryByLabelText(/Estado:/)).toBeNull()
      expect(screen.UNSAFE_getAllByType(Text)).toHaveLength(1)
    })
  })

  it('el ícono va en la tinta del tono, a 14 y con trazo 2,5', () => {
    render(<Etiqueta texto="Atrasado" variante="tarjeta" tono="atencion" icono={Clock} />)
    expect(screen.UNSAFE_getByType(Clock).props).toMatchObject({ size: 14, color: c.onState, strokeWidth: 2.5 })
  })

  it('sin ícono no dibuja ninguno', () => {
    render(<Etiqueta texto="Dato" variante="tarjeta" />)
    expect(screen.UNSAFE_queryAllByType(Clock)).toHaveLength(0)
  })
})
