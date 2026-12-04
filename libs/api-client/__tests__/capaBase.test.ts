import fs from 'fs'
import path from 'path'

/**
 * MA-01 (auditoría 10): la capa base (`libs/api-client`) no importa de las features: es al revés. Lo mismo vigila
 * ESLint (`no-restricted-imports`, en `warn`); este test lo deja fallar en el gate. Los tests y lo generado quedan afuera.
 */
const RAIZ = path.resolve(__dirname, '../../..')
const BASE = path.join(RAIZ, 'libs', 'api-client')
const DESDE_FEATURES = /\bfrom\s+['"][^'"]*\/features\/|\brequire\(\s*['"][^'"]*\/features\//

function archivos(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'generated' ? [] : archivos(p)
    return /\.(ts|tsx)$/.test(e.name) ? [p] : []
  })
}

describe('la capa base no depende de las features', () => {
  it('ningún archivo de libs/api-client importa de src/features', () => {
    const infractores = archivos(BASE)
      .filter((p) => DESDE_FEATURES.test(fs.readFileSync(p, 'utf8')))
      .map((p) => path.relative(RAIZ, p).split(path.sep).join('/'))
    expect(infractores).toEqual([])
  })

  it('el patrón sí reconoce un import de feature (la guarda no mira para otro lado)', () => {
    expect(DESDE_FEATURES.test(`export * from '@/features/cuentas/api/queries'`)).toBe(true)
    expect(DESDE_FEATURES.test(`import { x } from './compras'`)).toBe(false)
  })
})
