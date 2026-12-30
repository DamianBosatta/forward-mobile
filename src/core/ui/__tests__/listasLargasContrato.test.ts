import { readdirSync, readFileSync, statSync } from 'fs'
import { join, sep } from 'path'

/**
 * Contrato de las listas largas (S9 / REN-02): toda FlatList o SectionList lleva `LISTA_LARGA_PROPS`.
 * Las listas pesadas de una columna usan FlashList (listasFlashContrato) y no llevan estas props.
 * No hay excepciones (MP-09): ElegirProveedor y ListaUsuarios también llevan las props.
 */
const RAIZ = join(__dirname, '..', '..', '..', '..')

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return n === '__tests__' || n === 'node_modules' ? [] : archivos(p)
    return p.endsWith('.tsx') ? [p] : []
  })
}

describe('listas largas', () => {
  const todos = [...archivos(join(RAIZ, 'src')), ...archivos(join(RAIZ, 'app'))]
  const conLista = todos.filter((p) => /<(FlatList|SectionList)\b/.test(readFileSync(p, 'utf8')))

  it('encuentra las listas del proyecto', () => {
    expect(conLista.length).toBeGreaterThan(5)
  })

  it.each(
    conLista.map((p) => [p.slice(RAIZ.length + 1).split(sep).join('/'), p]),
  )('%s usa LISTA_LARGA_PROPS', (_nombre, p) => {
    const fuente = readFileSync(p, 'utf8')
    const abiertas = (fuente.match(/<(FlatList|SectionList)\b/g) ?? []).length
    const conProps = (fuente.match(/<(FlatList|SectionList)(<[^>]+>)?\s*\{\.\.\.LISTA_LARGA_PROPS\}/g) ?? []).length
    expect(conProps).toBe(abiertas)
  })

  // Sentry FORWARD-MOBILE-Z: on Android, React Native lets a list with sticky headers clip while it has no
  // header and turns clipping off once one appears; that toggle crashes the Fabric mount. Every sticky list
  // turns clipping off for good, overriding the `removeClippedSubviews: true` of LISTA_LARGA_PROPS.
  // No list has sticky headers today (the client list dropped its letter headers), so the samples below
  // keep the check itself honest while the rule waits for the next one.
  const recortaConEncabezadoFijo = (fuente: string): boolean => {
    const fijas = (fuente.match(/\b(stickySectionHeadersEnabled|stickyHeaderIndices)\b/g) ?? []).length
    const sinRecorte = (fuente.match(/removeClippedSubviews=\{false\}/g) ?? []).length
    return sinRecorte < fijas
  }

  it.each([
    ['<SectionList {...LISTA_LARGA_PROPS} stickySectionHeadersEnabled />', true],
    ['<FlatList {...LISTA_LARGA_PROPS} stickyHeaderIndices={[0]} />', true],
    ['<SectionList {...LISTA_LARGA_PROPS} stickySectionHeadersEnabled removeClippedSubviews={false} />', false],
    ['<FlatList {...LISTA_LARGA_PROPS} />', false],
  ])('detecta el recorte con encabezados fijos: %s', (fuente, recorta) => {
    expect(recortaConEncabezadoFijo(fuente)).toBe(recorta)
  })

  it('ninguna lista con encabezados fijos recorta vistas', () => {
    const queRecortan = todos
      .filter((p) => recortaConEncabezadoFijo(readFileSync(p, 'utf8')))
      .map((p) => p.slice(RAIZ.length + 1).split(sep).join('/'))
    expect(queRecortan).toEqual([])
  })
})
