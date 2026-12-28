import { contraste } from '../../src/core/ui/fw/__testing__/contraste'
import { radii, themeColors } from '../theme'

// Dirección C (S2, S4): superficies neutras, contorno fino, elegido con relleno suave y estados en relleno suave.
// Los valores son los de `tokens.css` (`[data-dir="c"]`); el teal de marca no cambia (S3).

const NEUTROS = {
  light: { bg: '#F4F6F5', surface: '#FFFFFF', surfaceAlt: '#EBEFEE', surface3: '#DFE5E3', border: '#DCE2E0', borderStrong: '#6B807C', text: '#14201D', textSecondary: '#52655F', brandSoft: '#DDF3EE', topBar: '#F4F6F5' },
  dark: { bg: '#080D0C', surface: '#121C1A', surfaceAlt: '#1A2623', surface3: '#23312E', border: '#283633', borderStrong: '#6A807C', text: '#EDF2F1', textSecondary: '#9DAFAC', brandSoft: '#0F2B26', topBar: '#080D0C' },
}

describe.each(['light', 'dark'] as const)('dirección C: superficies y estados (%s)', (modo) => {
  const c = themeColors[modo]

  it('neutros y tinte de elegido', () => {
    expect(c).toMatchObject(NEUTROS[modo])
  })

  it('el velo de la hoja sale de los neutros del tema, con la misma transparencia', () => {
    const [hex, alfa] = modo === 'light' ? [c.textMuted, '0.85'] : [c.bg, '0.80']
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    expect(c.veil).toBe(`rgba(${r}, ${g}, ${b}, ${alfa})`)
  })

  it('el borde de control llega a 3:1 sobre tarjeta y fondo', () => {
    for (const fondo of [c.surface, c.bg]) expect(contraste(c.borderStrong, fondo)).toBeGreaterThanOrEqual(3)
  })

  it('el texto de elegido llega a 4,5:1 sobre el tinte', () => {
    expect(contraste(c.brandInk, c.brandSoft)).toBeGreaterThanOrEqual(4.5)
  })

  it('el rojo de error (chip anulado) se lee sobre tarjeta y fondo', () => {
    for (const fondo of [c.surface, c.bg, c.chip.anulado.bg]) expect(contraste(c.chip.anulado.text, fondo)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['exito', 'advertencia', 'peligro', 'info'] as const)('aviso %s: texto 4,5:1 e ícono 3:1 sobre su relleno', (tono) => {
    const { fondo, texto, icono } = c.aviso[tono]
    expect(contraste(texto, fondo)).toBeGreaterThanOrEqual(4.5)
    expect(contraste(icono, fondo)).toBeGreaterThanOrEqual(3)
  })

  it('no queda ningún token de la marca vieja (lima y teal pleno)', () => {
    expect(c).not.toHaveProperty('lime')
    expect(c).not.toHaveProperty('teal')
  })

  it('cada chip suave se lee y ninguno usa el lima ni el teal de marca', () => {
    for (const { bg, text } of Object.values(c.chip)) {
      expect(contraste(text, bg)).toBeGreaterThanOrEqual(4.5)
      expect(['#E0EB3C', '#00AB96', c.brand]).not.toContain(bg)
    }
  })
})

it('los radios de la dirección C', () => {
  expect(radii).toMatchObject({ campo: 12, tarjeta: 16, tarjetaGrande: 16, tile: 16, fila: 16, hoja: 24, cantidad: 12, pastilla: 9999, boton: 14, chip: 10, estado: 6, iconoBoton: 12, segmento: 12, segmentoInterno: 9, aviso: 12 })
})
