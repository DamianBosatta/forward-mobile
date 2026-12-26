import fs from 'fs'
import path from 'path'

/**
 * Dirección C: en inicio, ventas, venta nueva y catálogo no se pinta lima ni el teal como estado,
 * y los pesos salen de la escala tipográfica (nunca escritos a mano).
 */
const AREAS = ['inicio', 'ventas', 'venta-nueva', 'catalogo', 'venta-sin-senal', 'pedidos', 'listas']
const RAIZ = path.resolve(__dirname, '../..')

function fuentes(carpeta: string): string[] {
  return fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(carpeta, e.name)
    if (e.isDirectory()) return e.name === '__tests__' || e.name === '__testing__' ? [] : fuentes(ruta)
    return /\.tsx?$/.test(e.name) ? [ruta] : []
  })
}

const archivos = AREAS.flatMap((a) => fuentes(path.join(RAIZ, a)))
const conCoincidencia = (patron: RegExp) => archivos.filter((a) => patron.test(fs.readFileSync(a, 'utf8'))).map((a) => path.relative(RAIZ, a))

describe('dirección C: pintura', () => {
  it('no usa lima', () => expect(conCoincidencia(/\.lime\b|#E0EB3C/i)).toEqual([]))
  it('no usa c.teal para marcar estados', () => expect(conCoincidencia(/\b(c|colors)\.teal\b/)).toEqual([]))
  it('no escribe pesos ni familias a mano', () => expect(conCoincidencia(/fontWeight|fontFamily/)).toEqual([]))
})
