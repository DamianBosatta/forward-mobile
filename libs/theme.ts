import { create } from 'zustand'
import * as SecureStore from 'expo-secure-store'
import { useColorScheme } from 'react-native'
import type { TextStyle } from 'react-native'
import { logger } from '@/core/utils/logger'

// ── Tokens FWD (restyle, spec docs/mobile/restyle-fwd/00-spec.md §2-4) ────
// Los dos temas usan los MISMOS nombres: la pantalla se programa una vez y el
// tema cambia los valores. Los hex son los aprobados por el dueño (2026-11-20/21; base neutra: 2026-12-28).
//
// Claves legadas (las consumen ~230 archivos) → token FWD. Una clave que se usa como TEXTO
// nunca apunta a un relleno (lime y rojo no se leen sobre blanco):
//   bg, background      → bg
//   surface, cardBg     → surface
//   surface2, inputBg    → surfaceAlt (surface3 es un paso más marcado: manija de la hoja)
//   border              → line (separadores); borderStrong → contorno de controles (3:1)
//   text                → text
//   textMuted, textSecondary, textDisabled → textMuted (el deshabilitado no baja el contraste)
//   brand               → acento de contorno/indicador/tinte (accentText: 3:1 sobre surface y bg)
//   brandInk            → accentText (texto de acento: el teal de cada tema)
//   brandSoft           → selección (tinte teal suave en los dos temas)
//   action, primary     → primaryBg (relleno de botón principal); onAction, onPrimary → primaryFg
//   primaryHover        → primaryBg presionado
//   danger              → rojo LEGIBLE como texto (claro #C52020, oscuro #FF6B5E); el relleno de la
//                         spec es dangerFill (#FF6B5E) con texto onState
//   warning             → #FFB020 (relleno de estado; solo íconos, puntos y rellenos con texto ink)
//   success, info, secondary → como hoy (S5)
//   glassBg, glassBorder→ superficie translúcida / borde (legado)

export type ThemeMode = 'dark' | 'light' | 'system'

export type ChipEstado =
  | 'confirmado'
  | 'pendiente'
  | 'porAutorizar'
  | 'enCurso'
  | 'entregado'
  | 'anulado'

export interface ChipColors {
  bg: string
  text: string
}

export interface ForwardColors {
  // ── Marca FWD (spec 00-spec.md §2): iguales en claro y oscuro ──
  ink: string // texto sobre estados
  // ── Por tema (spec §2) ──
  surfaceAlt: string
  accentText: string // texto de acento: el teal de los botones de cada tema
  primaryBg: string // botón principal
  primaryFg: string
  fabBg: string // "Nueva venta": el mismo teal del botón principal (dirección C, 2026-12-26)
  onFab: string
  /** Relleno de estado de la spec (solo estados, texto `onState`, siempre con el estado escrito). */
  dangerFill: string
  onState: string
  // ── "Hecho" y avance: un verde propio, con un tono por uso para que se lea ──
  hechoFill: string // relleno de lo hecho o de lo que tiene que saltar a la vista (letra o tilde en `onHecho`)
  onHecho: string
  hechoIcon: string // ícono o barra de avance sin relleno (3:1); no es color de letra
  hechoText: string // texto "hecho" sobre fondo o tarjeta (4,5:1)
  // ── Pestaña o filtro elegido: negro en claro, blanco en oscuro ──
  elegidoFill: string
  onElegido: string
  // ── Tokens aprobados ──
  brand: string // acentos (pestaña activa, foco, borde de selección): legible como contorno 3:1
  brandInk: string // enlaces y texto de acento (= accentText)
  brandSoft: string // selección
  action: string // botón primario y flotante legado (= primaryBg)
  onAction: string
  dangerStrong: string // botón de peligro
  onDangerStrong: string
  topBar: string // barra superior: sobre el fondo de la pantalla (= bg), sin franja oscura (receta FWD .header)
  onTopBar: string // texto secundario en la barra (= textSecondary)
  onTopBarStrong: string // título e íconos de la barra (= text)
  topBarBorder: string // contorno de controles y tramos pendientes sobre la barra (= border)
  panelOscuro: string // superficie siempre oscura: hero de saldo, cámara, panel del login (no es el encabezado)
  onPanelOscuro: string
  onPanelOscuroStrong: string
  panelOscuroBorder: string
  veil: string // velo de la hoja inferior
  veilInk12: string // `ink` al 12 %: dato o botón sobre una superficie de color (igual en los dos temas)
  veilInk20: string // `ink` al 20 %: pista de barra y aro sobre una superficie de color (igual en los dos temas)
  chip: Record<ChipEstado, ChipColors>
  /** Relleno suave de avisos y mensajes: el estado va en el borde y el ícono; el texto, en tinta. */
  aviso: Record<'exito' | 'advertencia' | 'peligro' | 'info', { fondo: string; borde: string; icono: string; texto: string }>
  /** Relleno pleno del estado con texto `ink` (pendiente: `surfaceAlt` con `text`). Los chips de estado usan `chip` (suave); este queda para las píldoras que lo pintan a mano. */
  chipFill: Record<ChipEstado, ChipColors>
  // ── Claves legadas (ver mapeo arriba) ──
  bg: string
  background: string
  surface: string
  surface2: string
  surface3: string
  border: string
  borderStrong: string
  text: string
  textMuted: string
  textSecondary: string
  textDisabled: string
  primary: string
  onPrimary: string // texto sobre fondos `primary` (legado)
  primaryHover: string
  secondary: string
  success: string
  warning: string
  danger: string // legible como texto (hay pantallas que lo usan así); el relleno de la spec es `dangerFill`
  info: string
  glassBg: string
  glassBorder: string
  inputBg: string
  cardBg: string
}

// Marca y estados: iguales en los dos temas. `success` e `info` siguen como hoy (S5: el teal de marca no marca estados).
const MARCA = { ink: '#201E1E' } as const
// `ink` (#201E1E) al 12 % y al 20 %: velos sobre una superficie de color, que no cambian con el tema.
const VELO_INK_12 = 'rgba(32, 30, 30, 0.12)'
const VELO_INK_20 = 'rgba(32, 30, 30, 0.2)'
// "Hecho": el mismo relleno con letra negra en los dos temas.
const HECHO = { hechoFill: '#06C167', onHecho: '#000000' } as const
const ESTADOS = {
  success: '#21C45D',
  warning: '#FFB020', // spec: solo estados, texto ink
  dangerFill: '#FF6B5E',
  onState: '#201E1E',
  info: '#0DA2E7',
} as const

function conLegados(t: {
  bg: string
  surface: string
  surfaceAlt: string
  surface3: string
  border: string
  borderStrong: string
  text: string
  textSecondary: string
  accentText: string
  primaryBg: string
  primaryFg: string
  primaryPressed: string
  danger: string
  glassBg: string
}) {
  return {
    ...MARCA,
    ...ESTADOS,
    ...HECHO,
    chipFill: {
      // Estados con colores de estado, nunca de marca: el lima y el teal son acción y marca (MV-06). Confirmado y
      // entregado son "bien" (success); los distingue la etiqueta, que el chip lleva siempre escrita.
      confirmado: { bg: ESTADOS.success, text: ESTADOS.onState },
      pendiente: { bg: t.surfaceAlt, text: t.text },
      porAutorizar: { bg: ESTADOS.warning, text: ESTADOS.onState },
      enCurso: { bg: ESTADOS.info, text: ESTADOS.onState },
      entregado: { bg: ESTADOS.success, text: ESTADOS.onState },
      anulado: { bg: ESTADOS.dangerFill, text: ESTADOS.onState },
    },
    surfaceAlt: t.surfaceAlt,
    accentText: t.accentText,
    primaryBg: t.primaryBg,
    primaryFg: t.primaryFg,
    fabBg: t.primaryBg,
    onFab: t.primaryFg,
    bg: t.bg,
    background: t.bg,
    surface: t.surface,
    surface2: t.surfaceAlt,
    surface3: t.surface3,
    border: t.border,
    borderStrong: t.borderStrong,
    text: t.text,
    textMuted: t.textSecondary,
    textSecondary: t.textSecondary,
    textDisabled: t.textSecondary,
    primary: t.primaryBg,
    onPrimary: t.primaryFg,
    primaryHover: t.primaryPressed,
    secondary: ESTADOS.info,
    danger: t.danger,
    glassBg: t.glassBg,
    glassBorder: t.borderStrong,
    inputBg: t.surfaceAlt,
    cardBg: t.surface,
  }
}

const LIGHT_COLORS: ForwardColors = {
  brand: '#00796A',
  brandInk: '#00796A',
  brandSoft: '#DDF3EE',
  action: '#00796A',
  onAction: '#FFFFFF',
  dangerStrong: '#C52020',
  onDangerStrong: '#FFFFFF',
  topBar: '#F6F6F6',
  onTopBar: '#545454',
  onTopBarStrong: '#141414',
  topBarBorder: '#E4E4E4',
  panelOscuro: '#141414',
  onPanelOscuro: '#ABABAB',
  onPanelOscuroStrong: '#F2F2F2',
  panelOscuroBorder: '#141414',
  veil: 'rgba(0, 0, 0, 0.5)', // negro al 50 %
  veilInk12: VELO_INK_12,
  veilInk20: VELO_INK_20,
  hechoIcon: '#0E8345',
  hechoText: '#13753A',
  elegidoFill: '#141414',
  onElegido: '#FFFFFF',
  chip: {
    confirmado: { bg: '#E6F6EC', text: '#13753A' },
    pendiente: { bg: '#EEEEEE', text: '#545454' },
    porAutorizar: { bg: '#FFF1D6', text: '#8A5A00' },
    enCurso: { bg: '#E1EEFB', text: '#0A4A80' },
    entregado: { bg: '#E6F6EC', text: '#13753A' },
    anulado: { bg: '#FFE6E3', text: '#B3261E' },
  },
  aviso: {
    exito: { fondo: '#E6F6EC', borde: '#8FD3A8', icono: '#13753A', texto: '#141414' },
    advertencia: { fondo: '#FFF3D6', borde: '#E9B949', icono: '#8A5A00', texto: '#141414' },
    peligro: { fondo: '#FFE6E3', borde: '#B3261E', icono: '#B3261E', texto: '#141414' },
    info: { fondo: '#FFFFFF', borde: '#E4E4E4', icono: '#545454', texto: '#141414' },
  },
  ...conLegados({
    bg: '#F6F6F6',
    surface: '#FFFFFF',
    surfaceAlt: '#EEEEEE',
    border: '#E4E4E4',
    borderStrong: '#868686',
    text: '#141414',
    textSecondary: '#545454',
    surface3: '#868686',
    accentText: '#00796A',
    primaryBg: '#00796A',
    primaryFg: '#FFFFFF',
    primaryPressed: '#005A4F',
    danger: '#C52020',
    glassBg: 'rgba(255, 255, 255, 0.85)',
  }),
}

const DARK_COLORS: ForwardColors = {
  brand: '#00B8A1',
  brandInk: '#00B8A1',
  brandSoft: '#0F2B26',
  action: '#00B8A1',
  onAction: '#201E1E',
  dangerStrong: '#C52020',
  onDangerStrong: '#FFFFFF',
  topBar: '#000000',
  onTopBar: '#ABABAB',
  onTopBarStrong: '#F2F2F2',
  topBarBorder: '#333333',
  panelOscuro: '#161616',
  onPanelOscuro: '#ABABAB',
  onPanelOscuroStrong: '#F2F2F2',
  panelOscuroBorder: '#333333',
  veil: 'rgba(0, 0, 0, 0.7)', // negro al 70 %
  veilInk12: VELO_INK_12,
  veilInk20: VELO_INK_20,
  hechoIcon: '#06C167',
  hechoText: '#06C167',
  elegidoFill: '#F2F2F2',
  onElegido: '#161616',
  chip: {
    confirmado: { bg: '#0F2A1A', text: '#4ADE80' },
    pendiente: { bg: '#292929', text: '#ABABAB' },
    porAutorizar: { bg: '#3A2E0C', text: '#FFC14D' },
    enCurso: { bg: '#0F2A42', text: '#8CC8FF' },
    entregado: { bg: '#0F2A1A', text: '#4ADE80' },
    anulado: { bg: '#3A1614', text: '#FF8A80' },
  },
  aviso: {
    exito: { fondo: '#0F2A1A', borde: '#1F5A36', icono: '#4ADE80', texto: '#F2F2F2' },
    advertencia: { fondo: '#2E2408', borde: '#6B5210', icono: '#FBBF24', texto: '#F2F2F2' },
    peligro: { fondo: '#3A1614', borde: '#FF8A80', icono: '#FF8A80', texto: '#F2F2F2' },
    info: { fondo: '#161616', borde: '#333333', icono: '#ABABAB', texto: '#F2F2F2' },
  },
  ...conLegados({
    bg: '#000000',
    surface: '#161616',
    surfaceAlt: '#292929',
    border: '#333333',
    borderStrong: '#7A7A7A',
    text: '#F2F2F2',
    textSecondary: '#ABABAB',
    surface3: '#7A7A7A',
    accentText: '#00B8A1',
    primaryBg: '#00B8A1',
    primaryFg: '#201E1E',
    primaryPressed: '#00A18D',
    danger: '#FF6B5E',
    glassBg: 'rgba(22, 22, 22, 0.85)',
  }),
}

export const themeColors: Record<'light' | 'dark', ForwardColors> = {
  light: LIGHT_COLORS,
  dark: DARK_COLORS,
}

// ── "Elegido" (dirección C) ─────────────────────────────────────────────────
/** Grosor del contorno de lo elegido. Va también sin elegir (transparente), para que elegir no mueva nada. */
export const BORDE_ELEGIDO = 1.5

/** La única marca de "elegido o activo": relleno suave y contorno teal (texto e ícono en `brandInk`). El relleno teal lleno queda para los botones. */
export function fondoElegido(c: ForwardColors, elegido: boolean, fondoSinElegir = 'transparent') {
  return {
    borderWidth: BORDE_ELEGIDO,
    borderColor: elegido ? c.brand : 'transparent',
    backgroundColor: elegido ? c.brandSoft : fondoSinElegir,
  }
}

// ── "Elegido" en la estética nueva: una marca por grupo ─────────────────────
// Reemplazan a `fondoElegido` (la marca anterior), que queda hasta que se migren todos sus usos.

/** Grosor del contorno de una fila, tarjeta u opción elegida. */
export const GROSOR_CONTORNO = 2

/** Pestañas y filtros en píldora (radio `radii.pastilla`): `caja` va al estilo del control; `texto` es el color del rótulo y del ícono. */
export function marcaDePastilla(c: ForwardColors, elegido: boolean) {
  return {
    caja: { backgroundColor: elegido ? c.elegidoFill : c.surfaceAlt, borderWidth: 0 },
    texto: elegido ? c.onElegido : c.text,
  }
}

/** Fila, tarjeta u opción: contorno en el color del texto (transparente sin elegir). El radio (`radii.contorno` en opciones) lo pone quien la usa; `fondo` es el relleno propio, igual elegida o no. */
export function marcaDeContorno(c: ForwardColors, elegido: boolean, fondo = 'transparent') {
  return {
    borderWidth: GROSOR_CONTORNO,
    borderColor: elegido ? c.text : 'transparent',
    backgroundColor: fondo,
  }
}

/** Ítem del menú lateral: relleno suave sin borde. El texto y el ícono van en `text` si está elegido; sin elegir quedan como los tenga el menú. */
export function marcaDeMenu(c: ForwardColors, elegido: boolean) {
  return { backgroundColor: elegido ? c.surfaceAlt : 'transparent', borderWidth: 0 }
}

// ── Fuentes de marca ───────────────────────────────────────────────────────
// Los colores sueltos de la app vieja (BRAND.blue, orange, green, red...) se quitaron: el color sale
// de useColors() y el estado, de StatusChip. Quedan solo los nombres de familia.

export const BRAND = {
  fontSans: 'Manrope_600SemiBold', // Familia de las pantallas viejas; la escala usa FONT (400/500/700/800)
  fontMono: 'JetBrains Mono',
} as const

// ── Fuente ─────────────────────────────────────────────────────────────────
// Manrope 400/500/700/800. Con fuentes propias, Android no elige el peso por fontWeight: el peso va en
// el nombre de la familia. `semibold` (600) queda solo para las pantallas que todavía la piden a mano.
export const FONT = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extrabold: 'Manrope_800ExtraBold',
} as const

// ── Escala tipográfica (dirección C) ───────────────────────────────────────
// Seis tamaños: 12, 14, 16, 20, 28 y 36. Pesos: 400 apoyo, 500 texto, 700 énfasis y títulos, 800 cifras.

export interface TextToken {
  fontFamily: string
  fontSize: number
  fontWeight: TextStyle['fontWeight']
  lineHeight: number
  letterSpacing?: number
}

type Peso = 400 | 500 | 700 | 800

const FAMILIA_POR_PESO: Record<Peso, string> = { 400: FONT.regular, 500: FONT.medium, 700: FONT.bold, 800: FONT.extrabold }

/** `tracking` en em (spec §3: -0.03em en títulos y números protagonistas). */
const texto = (fontSize: number, peso: Peso, lineHeight: number, tracking = 0): TextToken => ({
  fontFamily: FAMILIA_POR_PESO[peso],
  fontSize,
  fontWeight: String(peso) as TextStyle['fontWeight'],
  lineHeight,
  ...(tracking ? { letterSpacing: Math.round(fontSize * tracking * 100) / 100 } : null),
})

// Los nombres se conservan (los usan las pantallas): varios comparten tamaño y peso. El renglón solo
// crece si creció la letra, para no empujar lo que hay alrededor.
export const typeScale = {
  // Roles de la spec §3.
  tituloPantalla: texto(28, 700, 34, -0.03),
  numeroProtagonista: texto(36, 800, 42, -0.03), // con `importe` (cifras tabulares)
  tituloTarjeta: texto(20, 700, 26, -0.02),
  textoFila: texto(16, 700, 22),
  etiquetaChip: texto(12, 700, 16),
  // Escala general.
  titulo: texto(20, 700, 26), // título de pantalla y totales
  seccion: texto(20, 700, 26), // como en las láminas; revisar en capturas los nombres cortados a 1 o 2 renglones
  cuerpo: texto(16, 500, 24),
  cuerpoDestacado: texto(16, 700, 24), // nombres e importes de fila
  secundario: texto(14, 400, 20),
  filaCompacta: texto(14, 700, 18), // nombre y precio del renglón compacto del catálogo (maqueta aprobada)
  detalleCompacto: texto(12, 400, 16), // marca, código, stock y "por unidad" de ese mismo renglón
  etiqueta: texto(12, 700, 16), // solo chips y barra inferior
  // Cifras y títulos grandes (hero de reportes, consola del chofer, login).
  seccionGrande: texto(16, 700, 24), // botones xl y opciones grandes
  consolaTexto: texto(20, 700, 26), // acciones y direcciones de la consola
  tituloGrande: texto(20, 700, 26), // título de hoja o paso (y el campo de alto fijo del Stepper)
  destacado: texto(28, 800, 36), // importe grande
  consolaCifra: texto(28, 800, 36), // cifra de la parada
  cifraGrande: texto(36, 800, 40), // cifra del hero de inicio y saldo del cliente
  cifra: texto(36, 800, 44), // cifra hero (reportes)
  hero: texto(36, 800, 44), // marca en el login ancho
} as const

/**
 * Font scale cap for text inside fixed-height controls (Button, Fab, bars, Field...): the text follows
 * the system font size up to this multiplier so it is never clipped. Single source of every
 * `maxFontSizeMultiplier` in the app (forward-ui, references/mobile.md).
 */
export const maxFontScale = 1.3

/** Importes: cifras tabulares (alinear a la derecha en la pantalla). */
export const importe: TextStyle = { fontVariant: ['tabular-nums'] }

// ── Radios, espaciado y sombra (plan §7.1) ─────────────────────────────────

export const radii = {
  campo: 12,
  tarjeta: 16,
  hoja: 24,
  pastilla: 9999,
  tarjetaGrande: 16,
  tile: 16,
  fila: 16,
  cantidad: 12,
  boton: 14,
  chip: 10,
  estado: 6,
  iconoBoton: 12,
  segmento: 12,
  segmentoInterno: 9,
  aviso: 12,
  // Estética nueva (maqueta 06). Las claves de arriba se van reemplazando archivo por archivo.
  /** Tarjeta de contenido, plana. */
  tarjetaPlana: 12,
  /** Botón de acción. */
  botonRecto: 8,
  /** Campo de texto (el buscador va en `pastilla`). */
  entradaDeTexto: 8,
  /** Esquinas de arriba de la hoja inferior. */
  hojaSuperior: 16,
  /** Ventana de diálogo. */
  ventana: 12,
  /** Contorno de la opción elegida (`marcaDeContorno`). */
  contorno: 12,
  /** Ítem del menú lateral (`marcaDeMenu`). */
  itemDeMenu: 8,
} as const

/** Base 4, como --space-1 … --space-12 de la web. */
export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const

/** --shadow-md de la web: la sombra de lo que flota (hojas, FAB, tarjetas de acción). Claro: 0 4px 6px -1px / 0,1. Oscuro: 0 4px 8px -1px / 0,5. */
export const shadowMd = {
  light: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 4,
  },
  dark: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 4,
  },
} as const

/** Las tarjetas de contenido son planas: no dibujan sombra. Lo que flota usa `shadowMd`. */
const SIN_SOMBRA = {
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
} as const

export const shadowSm = {
  light: SIN_SOMBRA,
  dark: SIN_SOMBRA,
} as const

// ── Design Tokens (legado) ─────────────────────────────────────────────────
// Los usan pantallas viejas. Código nuevo: typeScale, radii, space, shadowMd.

export type TypographyToken = {
  size: number
  lineHeight: number
  weight?: TextStyle['fontWeight']
}

export const tokens = {
  radius: {
    none: 0,
    sm: 8,
    md: radii.campo,
    lg: radii.tarjeta,
    xl: radii.hoja,
    '2xl': 32,
    full: radii.pastilla,
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    '2xl': 48,
  },
  shadows: {
    sm: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    },
    md: shadowMd.light,
    lg: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.2,
      shadowRadius: 16,
      elevation: 8,
    },
    premium: {
      shadowColor: '#00d1c1',
      shadowOffset: { width: 0, height: 20 },
      shadowOpacity: 0.25,
      shadowRadius: 40,
      elevation: 15,
    }
  },
  typography: {
    xs:    { size: 10, lineHeight: 14 } as TypographyToken,
    sm:    { size: 12, lineHeight: 16 } as TypographyToken,
    base:  { size: 14, lineHeight: 20 } as TypographyToken,
    md:    { size: 16, lineHeight: 22 } as TypographyToken,
    lg:    { size: 18, lineHeight: 24 } as TypographyToken,
    xl:    { size: 22, lineHeight: 28 } as TypographyToken,
    '2xl': { size: 26, lineHeight: 32 } as TypographyToken,
    '3xl': { size: 32, lineHeight: 38 } as TypographyToken,
  },
  fontFamily: {
    sans: BRAND.fontSans,
    mono: BRAND.fontMono,
  },
}

// ── Theme Store (Zustand + SecureStore) ────────────────────────────────────

const STORAGE_KEY = 'forward_theme_mode'

interface ThemeState {
  mode: ThemeMode
  isHydrated: boolean
  setMode: (mode: ThemeMode) => Promise<void>
  hydrate: () => Promise<void>
}

export const useThemeStore = create<ThemeState>((set) => ({
  mode: 'system', // "Como el teléfono" (plan §10)
  isHydrated: false,

  setMode: async (mode: ThemeMode) => {
    set({ mode })
    try {
      await SecureStore.setItemAsync(STORAGE_KEY, mode)
    } catch (err) {
      // La elección vale en esta sesión aunque no se pueda guardar.
      logger.warn('No se pudo guardar el modo de tema', err)
    }
  },

  hydrate: async () => {
    try {
      const stored = await SecureStore.getItemAsync(STORAGE_KEY)
      if (stored && (stored === 'dark' || stored === 'light' || stored === 'system')) {
        set({ mode: stored as ThemeMode, isHydrated: true })
      } else {
        set({ isHydrated: true })
      }
    } catch {
      set({ isHydrated: true })
    }
  },
}))

// ── Hook: Resolved Colors ──────────────────────────────────────────────────

export function useColors(): ForwardColors {
  return useIsDark() ? DARK_COLORS : LIGHT_COLORS
}

export function useIsDark(): boolean {
  const { mode } = useThemeStore()
  // useColorScheme se suscribe al sistema: re-renderiza cuando el teléfono cambia.
  const systemScheme = useColorScheme()

  if (mode === 'system') {
    return systemScheme !== 'light'
  }

  return mode === 'dark'
}


/** `shadowSm` del esquema activo, para `...sombra` en las tarjetas de contenido. */
export function useSombraTarjeta() {
  return shadowSm[useIsDark() ? 'dark' : 'light']
}

