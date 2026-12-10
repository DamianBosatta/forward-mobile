import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative, sep } from 'path'

/**
 * La marca de "lo último guardado" la dibuja solo AvisoGuardado: es quien sabe si el aviso global ya está a la vista.
 * Una pantalla que arme el aviso a mano con `textoSinConexion` vuelve a mostrar dos avisos juntos.
 */
const RAIZ = join(__dirname, '..', '..', '..', '..')

function tsx(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) return n === '__tests__' ? [] : tsx(ruta)
    return /\.tsx?$/.test(n) ? [ruta] : []
  })
}

it('ninguna pantalla arma a mano la marca de lo guardado', () => {
  const aMano = [join(RAIZ, 'app'), join(RAIZ, 'src', 'features')]
    .flatMap(tsx)
    .filter((ruta) => /\btextoSinConexion\b/.test(readFileSync(ruta, 'utf8')))
    .map((ruta) => relative(RAIZ, ruta).split(sep).join('/'))
  expect(aMano).toEqual([])
})
