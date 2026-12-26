import { FONT, typeScale, type TextToken } from '../theme'

/** Direction C type scale: Manrope, 6 sizes, weights 400/500/700/800. */

const NOMBRES = [
  'tituloPantalla',
  'numeroProtagonista',
  'tituloTarjeta',
  'textoFila',
  'etiquetaChip',
  'titulo',
  'seccion',
  'cuerpo',
  'cuerpoDestacado',
  'secundario',
  'filaCompacta',
  'detalleCompacto',
  'etiqueta',
  'seccionGrande',
  'consolaTexto',
  'tituloGrande',
  'destacado',
  'consolaCifra',
  'cifraGrande',
  'cifra',
  'hero',
]

const FAMILIAS: Record<string, string> = {
  '400': 'Manrope_400Regular',
  '500': 'Manrope_500Medium',
  '700': 'Manrope_700Bold',
  '800': 'Manrope_800ExtraBold',
}

const tokens = Object.entries(typeScale) as [string, TextToken][]

describe('escala tipográfica', () => {
  it('conserva los 21 nombres que usan las pantallas', () => {
    expect(Object.keys(typeScale).sort()).toEqual([...NOMBRES].sort())
  })

  it('usa a lo sumo 6 tamaños y ninguno menor a 12', () => {
    const tamanos = [...new Set(tokens.map(([, t]) => t.fontSize))]
    expect(tamanos.length).toBeLessThanOrEqual(6)
    expect(Math.min(...tamanos)).toBeGreaterThanOrEqual(12)
  })

  it.each(tokens)('%s lleva un peso de la escala con su familia y un renglón que no lo corta', (_nombre, t) => {
    expect(Object.keys(FAMILIAS)).toContain(t.fontWeight)
    expect(t.fontFamily).toBe(FAMILIAS[String(t.fontWeight)])
    expect(t.lineHeight).toBeGreaterThanOrEqual(t.fontSize)
  })

  it('FONT.regular y FONT.medium son los pesos 400 y 500 reales', () => {
    expect(FONT).toMatchObject({
      regular: 'Manrope_400Regular',
      medium: 'Manrope_500Medium',
      semibold: 'Manrope_600SemiBold',
    })
  })
})
