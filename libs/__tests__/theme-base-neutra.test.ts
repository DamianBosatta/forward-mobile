import { contraste } from '../../src/core/ui/fw/__testing__/contraste'
import { radii, themeColors } from '../theme'

// Base neutra (2026-12-28): fondo, tarjeta, rellenos, líneas y texto sin tinte verde; el botón principal no cambia;
// "hecho" y avance en un verde propio, con un tono por uso para que se lea.

const NEUTROS = {
  light: { bg: '#F6F6F6', surface: '#FFFFFF', surfaceAlt: '#EEEEEE', surface3: '#868686', border: '#E4E4E4', borderStrong: '#868686', text: '#141414', textSecondary: '#545454', inputBg: '#EEEEEE', topBar: '#F6F6F6' },
  dark: { bg: '#000000', surface: '#161616', surfaceAlt: '#292929', surface3: '#7A7A7A', border: '#333333', borderStrong: '#7A7A7A', text: '#F2F2F2', textSecondary: '#ABABAB', inputBg: '#292929', topBar: '#000000' },
}

const DERIVADOS = {
  light: { panelOscuro: '#141414', panelOscuroBorder: '#141414', onPanelOscuro: '#ABABAB', onPanelOscuroStrong: '#F2F2F2', glassBg: 'rgba(255, 255, 255, 0.85)', veil: 'rgba(0, 0, 0, 0.5)' },
  dark: { panelOscuro: '#161616', panelOscuroBorder: '#333333', onPanelOscuro: '#ABABAB', onPanelOscuroStrong: '#F2F2F2', glassBg: 'rgba(22, 22, 22, 0.85)', veil: 'rgba(0, 0, 0, 0.7)' },
}

const HECHO = {
  light: { hechoFill: '#06C167', onHecho: '#000000', hechoIcon: '#0E8345', hechoText: '#13753A' },
  dark: { hechoFill: '#06C167', onHecho: '#000000', hechoIcon: '#06C167', hechoText: '#06C167' },
}

// Pestaña o filtro elegido: negro en claro, blanco en oscuro.
const ELEGIDO = {
  light: { elegidoFill: '#141414', onElegido: '#FFFFFF' },
  dark: { elegidoFill: '#F2F2F2', onElegido: '#161616' },
}

it('el botón principal no cambia: #00796A en claro y #00B8A1 en oscuro', () => {
  const { light, dark } = themeColors
  expect([light.primaryBg, light.primaryFg, light.action, light.fabBg]).toEqual(['#00796A', '#FFFFFF', '#00796A', '#00796A'])
  expect([dark.primaryBg, dark.primaryFg, dark.action, dark.fabBg]).toEqual(['#00B8A1', '#201E1E', '#00B8A1', '#00B8A1'])
})

describe.each(['light', 'dark'] as const)('base neutra: superficies y estados (%s)', (modo) => {
  const c = themeColors[modo]

  it('neutros de la tabla de colores', () => {
    expect(c).toMatchObject(NEUTROS[modo])
  })

  it('superficie oscura, superficie translúcida y velo de la hoja, sin tinte', () => {
    expect(c).toMatchObject(DERIVADOS[modo])
  })

  it('"hecho": relleno, lo que va encima, ícono o barra y texto', () => {
    expect(c).toMatchObject(HECHO[modo])
  })

  it('"hecho" se lee: 4,5:1 sobre su relleno y como texto; 3:1 como ícono o barra', () => {
    expect(contraste(c.onHecho, c.hechoFill)).toBeGreaterThanOrEqual(4.5)
    for (const fondo of [c.surface, c.bg, c.surfaceAlt]) expect(contraste(c.hechoIcon, fondo)).toBeGreaterThanOrEqual(3)
    for (const fondo of [c.surface, c.bg, c.surfaceAlt]) expect(contraste(c.hechoText, fondo)).toBeGreaterThanOrEqual(4.5)
  })

  it('pestaña o filtro elegido: negro o blanco, y se lee', () => {
    expect(c).toMatchObject(ELEGIDO[modo])
    expect(contraste(c.onElegido, c.elegidoFill)).toBeGreaterThanOrEqual(4.5)
  })

  it('el chip pendiente es gris neutro', () => {
    expect(c.chip.pendiente).toEqual({ bg: c.surfaceAlt, text: c.textSecondary })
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

it('los radios siguen como hoy', () => {
  expect(radii).toMatchObject({ campo: 12, tarjeta: 16, tarjetaGrande: 16, tile: 16, fila: 16, hoja: 24, cantidad: 12, pastilla: 9999, boton: 14, chip: 10, estado: 6, iconoBoton: 12, segmento: 12, segmentoInterno: 9, aviso: 12 })
})
