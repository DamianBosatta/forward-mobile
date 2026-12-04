/**
 * MA-04 (auditoría 10, MF-03 y MF-05): las copias de reglas de la web que viven fuera de `libs/reglas` (la tabla de
 * rutas y el total de venta) las compara `check:reglas` con forward-system. Acá: la comparación falla con una copia
 * distinta y pasa con la real, y, si el repo está a mano (FORWARD_SYSTEM_REPO, default ../fs-combo; ref
 * FORWARD_SYSTEM_REF, default origin/main), las copias de la app son las de la web.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { COPIAS, compararCopia } = require('../../../../scripts/check-reglas-copias') as {
  COPIAS: {
    nombre: string
    local: string
    fuente: string
    delLocal: (t: string) => string
    delaWeb: (t: string) => string
    exacta: boolean
  }[]
  compararCopia: (c: unknown, local: string, web: string) => string | null
}

const RAIZ = path.resolve(__dirname, '../../../..')
const repo = path.resolve(RAIZ, process.env.FORWARD_SYSTEM_REPO || path.join('..', 'fs-combo'))
const ref = process.env.FORWARD_SYSTEM_REF || 'origin/main'
const git = (args: string[]) => spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
const hayRepo = fs.existsSync(repo) && git(['rev-parse', '--git-dir']).status === 0
const conRepo = hayRepo ? it : it.skip

const REGLA_CONFIGURACION = "  { prefix: '/configuracion', requiere: { modulo: 'MOD_CONFIGURACION' } },\n"
const copia = (nombre: string) => COPIAS.find((c) => c.nombre === nombre)!
const leerLocal = (c: { local: string }) => fs.readFileSync(path.join(RAIZ, c.local), 'utf8')

/** Un archivo de la web mínimo, armado con lo que la copia local trae entre sus marcadores o su función. */
const webDeRutas = (bloque: string) => `import x from 'y'\n\n${bloque}\nexport function cumple() {}\n`
const webDeTotal = (bloque: string) => `import {} from '@forward/reglas'\n\n/** doc */\n${bloque}\n/** otra */\nexport function subtotalDeLista() {}\n`

describe('REGLAS_DE_RUTA: la copia de la app es la de la web', () => {
  const c = copia('REGLAS_DE_RUTA')
  const local = leerLocal(c)
  const bloque = c.delLocal(local)

  it('pasa con la copia real', () => {
    expect(compararCopia(c, local, webDeRutas(bloque))).toBeNull()
  })

  it('falla si a la copia le falta una regla de la web (ya pasó con /configuracion)', () => {
    const sinRegla = local.replace(REGLA_CONFIGURACION, '')
    expect(sinRegla).not.toBe(local)
    expect(compararCopia(c, sinRegla, webDeRutas(bloque))).toMatch(/reglasDeRuta\.ts.*REGLAS_DE_RUTA.*permisos\.ts/)
  })

  it('falla si una regla cambia de módulo', () => {
    const alterada = local.replace("requiere: { modulo: 'MOD_CONFIGURACION' } }", "requiere: { modulo: 'MOD_VENTAS' } }")
    expect(compararCopia(c, alterada, webDeRutas(bloque))).not.toBeNull()
  })

  it('ignora CRLF de la copia de trabajo', () => {
    expect(compararCopia(c, local.replace(/\n/g, '\r\n'), webDeRutas(bloque))).toBeNull()
  })
})

describe('calcularTotalesVenta: la copia de la app es la de la web', () => {
  const c = copia('calcularTotalesVenta')
  const local = leerLocal(c)
  const bloque = c.delLocal(local)

  it('pasa con la copia real, aunque prettier la acomode distinto y los imports sean de otra ruta', () => {
    const acomodada = bloque
      .replace(/\n {2}/g, '\n    ')
      .replace('dividirPorCien(multiplicarDecimales(subtotal, aDecimal(params.descuentoGeneralPct)))', 'dividirPorCien(\n multiplicarDecimales(subtotal, aDecimal(params.descuentoGeneralPct)),\n)')
    expect(acomodada).not.toBe(bloque)
    expect(compararCopia(c, local, webDeTotal(acomodada))).toBeNull()
  })

  it('falla si el redondeo del descuento cambia de orden', () => {
    const alterada = local.replace('redondearDecimal(descuento)', 'redondearDecimal(redondearDecimal(descuento))')
    expect(alterada).not.toBe(local)
    expect(compararCopia(c, alterada, webDeTotal(bloque))).toMatch(/totalVenta\.ts.*calcularTotalesVenta.*total-venta\.ts/)
  })

  it('falla si falta la función', () => {
    expect(() => compararCopia(c, 'export const x = 1', webDeTotal(bloque))).toThrow(/calcularTotalesVenta/)
  })
})

describe('contra forward-system', () => {
  for (const c of COPIAS) {
    conRepo(`${c.local} coincide con ${c.fuente} (${ref})`, () => {
      const show = git(['show', `${ref}:${c.fuente}`])
      expect(show.status).toBe(0)
      expect(compararCopia(c, leerLocal(c), show.stdout)).toBeNull()
    })
  }
})
