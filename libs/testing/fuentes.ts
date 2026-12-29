/** Solo para tests: lo usan las pruebas guardianas que recorren el código de la app. */
import { readdirSync } from 'fs'
import { join } from 'path'

/** Todos los `.ts` y `.tsx` de `carpeta`, sin pruebas ni dependencias. */
export function fuentes(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(carpeta, e.name)
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'node_modules' ? [] : fuentes(ruta)
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [ruta] : []
  })
}
