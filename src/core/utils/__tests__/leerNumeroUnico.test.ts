import fs from 'fs'
import path from 'path'

/**
 * MF-07 (auditoría 10): `leerNumero` vive en `src/core/utils/numero`. Ninguna feature lo importa desde la carpeta de
 * otra (antes lo hacían siete archivos de cuentas, gastos y tesorería, a través de `venta-nueva/lib/linea`).
 */
const RAIZ = path.resolve(__dirname, '../../../..')
const IMPORTA_DE_VENTA_NUEVA = /import\s*\{[^}]*\b(leerNumero|mostrarNumero)\b[^}]*\}\s*from\s*['"]@\/features\/venta-nueva\/lib\/linea['"]/

function archivos(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return e.name === '__tests__' ? [] : archivos(p)
    return /\.(ts|tsx)$/.test(e.name) ? [p] : []
  })
}

describe('un solo parser de números', () => {
  it('ninguna feature importa leerNumero ni mostrarNumero desde venta-nueva', () => {
    const infractores = archivos(path.join(RAIZ, 'src'))
      .map((p) => path.relative(RAIZ, p).split(path.sep).join('/'))
      .filter((rel) => IMPORTA_DE_VENTA_NUEVA.test(fs.readFileSync(path.join(RAIZ, rel), 'utf8')))
    expect(infractores).toEqual([])
  })

  it('el patrón sí reconoce el import viejo (la guarda no mira para otro lado)', () => {
    expect(IMPORTA_DE_VENTA_NUEVA.test(`import { leerNumero } from '@/features/venta-nueva/lib/linea'`)).toBe(true)
    expect(IMPORTA_DE_VENTA_NUEVA.test(`import { leerNumero } from '@/core/utils/numero'`)).toBe(false)
  })
})
