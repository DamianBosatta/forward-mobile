import { readdirSync, readFileSync } from 'fs'
import { join, relative, resolve } from 'path'

// S1: los avisos salen por `avisar()`, que en Android los muestra en la ventana de la app. Ningún otro archivo llega al
// aviso del sistema: un solo lugar decide cuál se usa.
const RAIZ = resolve(__dirname, '../..')
const LA_PIEZA = 'src/core/avisos/avisar.ts'

// Cualquier forma de llegar a `Alert`: importarlo, reexportarlo o desarmarlo (con o sin otro nombre), leerlo de un
// espacio de nombres, traer su módulo interno o llamarlo. `TriangleAlert`, `AlertButton` y similares no cuentan.
const LLEGA_AL_AVISO_DEL_SISTEMA = new RegExp([
  /\{[^{}]*\bAlert\b[^{}]*\}\s*from\s*['"]react-native['"]/,
  /\{[^{}]*\bAlert\b[^{}]*\}\s*=(?!=)/,
  /\.\s*Alert\b|\[\s*['"]Alert['"]\s*\]/,
  /['"]react-native\/Libraries\/Alert\//,
  /\bAlert\s*(\?\.|\.|\[\s*['"])\s*(alert|prompt)\b/,
].map((r) => r.source).join('|'), 'g')

/** Los comentarios pueden nombrarlo. Se borran sin mover las líneas; ni el `//` de una dirección web ni el de `image/*` abren uno. */
const sinComentarios = (texto: string) =>
  texto.replace(/(?<![\w'"`])\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

function fuentes(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(carpeta, e.name)
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'node_modules' ? [] : fuentes(ruta)
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [ruta] : []
  })
}

/** La línea de cada coincidencia, para que la falla diga dónde está. */
const lineas = (texto: string) => {
  const codigo = sinComentarios(texto)
  return [...codigo.matchAll(LLEGA_AL_AVISO_DEL_SISTEMA)].map((m) => codigo.slice(0, m.index).split('\n').length)
}

describe('los avisos salen por la pieza', () => {
  it('solo `avisar.ts` llega al aviso del sistema', () => {
    const archivos = ['app', 'src', 'libs', 'hooks']
      .flatMap((d) => fuentes(join(RAIZ, d)))
      .map((ruta) => relative(RAIZ, ruta).replace(/\\/g, '/'))
    expect(archivos.length).toBeGreaterThan(100)
    // Si la pieza se muda o deja de usarlo, este control ya no mira nada: también falla.
    expect(archivos).toContain(LA_PIEZA)
    expect(lineas(readFileSync(join(RAIZ, LA_PIEZA), 'utf8'))).not.toEqual([])
    expect(
      archivos.filter((a) => a !== LA_PIEZA).flatMap((a) => lineas(readFileSync(join(RAIZ, a), 'utf8')).map((n) => `${a}:${n}`)),
    ).toEqual([])
  })

  it.each([
    "import { Alert } from 'react-native'",
    "import {\n  View,\n  Alert as Aviso,\n} from 'react-native'",
    "export { Alert } from 'react-native'",
    "const { Alert: aviso } = require('react-native')",
    "import * as RN from 'react-native'\nRN.Alert.alert('Hola')",
    "RN['Alert'].alert('Hola')",
    "import Aviso from 'react-native/Libraries/Alert/Alert'",
    "Alert.alert('Hola')",
    "Alert.prompt('Hola')",
    "const tipo = 'image/*'; Alert.alert('Hola') /* fin */",
    "const { alert } = Alert\nconst url = 'https://x'; Alert?.alert('Hola')",
  ])('lo encuentra escrito así: %j', (codigo) => {
    expect(lineas(codigo)).not.toEqual([])
  })

  it.each([
    "import { TriangleAlert } from 'lucide-react-native'",
    "import type { AlertButton } from 'react-native'",
    "// se usa igual que Alert.alert",
    "/** Como\n * `Alert.alert`. */",
    "avisar('Hola')",
  ])('no confunde: %j', (codigo) => {
    expect(lineas(codigo)).toEqual([])
  })
})
