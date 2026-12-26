import { readdirSync, readFileSync } from 'fs'
import { join, relative, resolve } from 'path'

// Dirección C (S2, S3): la única marca es el teal de los botones. Ningún archivo de la app pinta el lima ni el teal
// pleno de la marca vieja. Solo quedan afuera dónde se definen los tokens y el logo.
const RAIZ = resolve(__dirname, '../..')
const DEFINICIONES_Y_LOGO = ['libs/theme.ts', 'src/core/ui/fw/LogoForward.tsx']

// Acceso al token (`c.lime`, `colors['teal']`, `const { teal } = useColors()`) o su valor escrito a mano.
const PINTA_LA_MARCA_VIEJA = /\.(lime|teal)\b|\[['"](lime|teal)['"]\]|\{[^{}]*\b(lime|teal)\b[^{}]*\}\s*=\s*(useColors\(|colors\b|c\b|themeColors|MARCA)|#e0eb3c|#00ab96/i

// En estas áreas los pesos salen además de la escala tipográfica (nunca escritos a mano).
const AREAS_SIN_PESOS_A_MANO = ['inicio', 'ventas', 'venta-nueva', 'catalogo', 'venta-sin-senal', 'pedidos', 'listas'].map((a) => `src/features/${a}/`)

function fuentes(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(carpeta, e.name)
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'node_modules' ? [] : fuentes(ruta)
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [ruta] : []
  })
}

const archivos = ['app', 'src', 'libs']
  .flatMap((d) => fuentes(join(RAIZ, d)))
  .map((ruta) => relative(RAIZ, ruta).replace(/\\/g, '/'))

/** `ruta:línea` de cada línea que cumple el patrón, para que la falla diga dónde está. */
const coincidencias = (lista: string[], patron: RegExp) =>
  lista.flatMap((a) =>
    readFileSync(join(RAIZ, a), 'utf8')
      .split('\n')
      .flatMap((linea, i) => (patron.test(linea) ? [`${a}:${i + 1}`] : [])),
  )

describe('dirección C: pintura', () => {
  it('ningún archivo de app, src ni libs pinta el lima ni el teal pleno', () => {
    const revisados = archivos.filter((a) => !DEFINICIONES_Y_LOGO.includes(a))
    expect(revisados.length).toBeGreaterThan(100)
    expect(coincidencias(revisados, PINTA_LA_MARCA_VIEJA)).toEqual([])
  })

  it('no escribe pesos ni familias a mano en inicio, ventas, venta nueva y catálogo', () => {
    const revisados = archivos.filter((a) => AREAS_SIN_PESOS_A_MANO.some((area) => a.startsWith(area)) && !a.includes('/__testing__/'))
    expect(revisados.length).toBeGreaterThan(0)
    expect(coincidencias(revisados, /fontWeight|fontFamily/)).toEqual([])
  })
})
