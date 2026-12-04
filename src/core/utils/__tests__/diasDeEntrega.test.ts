import fs from 'fs'
import path from 'path'
import { CLAVES_DE_SEMANA, diaDeSemanaHabilitado } from '../diasDeEntrega'

/** MF-02 (auditoría 10): la lista de claves de los días de entrega existe una sola vez. */
const RAIZ = path.resolve(__dirname, '../../../..')
const LISTA = /'lunes'\s*,\s*'martes'\s*,\s*'miercoles'/

function archivos(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'generated' ? [] : archivos(p)
    return /\.(ts|tsx)$/.test(e.name) ? [p] : []
  })
}

describe('días de entrega', () => {
  it('el día de la semana está habilitado solo si el servidor lo marca en true', () => {
    const dias = { lunes: true, martes: false, miercoles: true }
    expect([0, 1, 2, 3, 4].map((n) => diaDeSemanaHabilitado(dias, n))).toEqual([false, true, false, true, false])
    expect(diaDeSemanaHabilitado({}, 3)).toBe(false)
  })

  it('las claves van de domingo (0) a sábado (6), como Date.getDay', () => {
    expect(CLAVES_DE_SEMANA[0]).toBe('domingo')
    expect(CLAVES_DE_SEMANA[3]).toBe('miercoles')
    expect(CLAVES_DE_SEMANA[6]).toBe('sabado')
  })

  it('ningún otro archivo repite la lista de claves de la semana', () => {
    const copias = archivos(path.join(RAIZ, 'src'))
      .map((p) => path.relative(RAIZ, p).split(path.sep).join('/'))
      .filter((rel) => rel !== 'src/core/utils/diasDeEntrega.ts')
      .filter((rel) => LISTA.test(fs.readFileSync(path.join(RAIZ, rel), 'utf8')))
    expect(copias).toEqual([])
  })
})
