/**
 * Cada aviso que puede mandar el servidor tiene nombre e icono, y cada destino lleva a una
 * pantalla que existe en `app/` o no navega. Los valores salen del `schema.ts` GENERADO (no de
 * una copia a mano): un destino o tipo nuevo del contrato sin mapear hace fallar este test.
 */
import { existsSync, readdirSync, readFileSync } from 'fs'
import { join, resolve } from 'path'
import { Truck } from 'lucide-react-native'
import { themeColors } from '@/libs/theme'
import { AVISO_POR_TIPO, GRUPOS_DE_AVISOS, estiloDeGrupo, esAvisoFiscal, RUTA_POR_DESTINO, avisoDeTipo, grupoDeTipo, rutaDeAccion, type AccionDestino } from '../avisos'

const RAIZ = resolve(__dirname, '../../../..')
const SCHEMA = readFileSync(join(RAIZ, 'libs/api-client/generated/schema.ts'), 'utf8')

function valoresDelEnum(nombre: string): string[] {
  const linea = new RegExp(`\\n\\s{8}${nombre}: ((?:"[^"]+"(?: \\| )?)+);`).exec(SCHEMA)
  if (!linea) throw new Error(`${nombre} no está en schema.ts: ¿se regeneró el cliente?`)
  return Array.from(linea[1].matchAll(/"([^"]+)"/g), (m) => m[1])
}

/** `/ventas/abc` existe si hay `app/(tabs)/ventas/abc.tsx`, `[id].tsx` o `abc/index.tsx`. */
function pantallaExiste(ruta: string): boolean {
  let dir = join(RAIZ, 'app', '(tabs)')
  const segmentos = ruta.split('?')[0].split('/').filter(Boolean)
  for (const [i, seg] of segmentos.entries()) {
    const ultimo = i === segmentos.length - 1
    const dinamico = readdirSync(dir).find((n) => /^\[.+\](\.tsx)?$/.test(n))
    if (ultimo) {
      if (existsSync(join(dir, `${seg}.tsx`)) || existsSync(join(dir, seg, 'index.tsx'))) return true
      return !!dinamico && dinamico.endsWith('.tsx')
    }
    if (existsSync(join(dir, seg))) dir = join(dir, seg)
    else if (dinamico && !dinamico.endsWith('.tsx')) dir = join(dir, dinamico)
    else return false
  }
  return false
}

describe('avisos del servidor', () => {
  it.each(valoresDelEnum('TipoNotificacion'))('el tipo %s tiene nombre e icono', (tipo) => {
    const aviso = avisoDeTipo(tipo)
    expect(aviso?.etiqueta).toBeTruthy()
    expect(aviso?.Icono).toBeTruthy()
  })

  it.each(valoresDelEnum('AccionDestino'))('el destino %s lleva a una pantalla que existe o no navega', (destino) => {
    // Decidido a propósito: sin entrada, un destino nuevo no navegaría y nadie se enteraría.
    expect(Object.keys(RUTA_POR_DESTINO)).toContain(destino)
    const ruta = rutaDeAccion({ destino: destino as AccionDestino, entidadId: 'abc-123', etiqueta: 'Ver' })
    if (ruta !== null) expect(pantallaExiste(ruta)).toBe(true)
  })

  it('los avisos de talonario de remitos (23 y 24) se nombran por lo que pasa', () => {
    expect(avisoDeTipo('TalonarioRemitoPorVencer')?.etiqueta).toBe('CAI de remitos por vencer')
    expect(avisoDeTipo('TalonarioRemitoPorAgotarse')?.etiqueta).toBe('Talonario de remitos por agotarse')
  })

  it('Configuración de facturación (destino 12) no navega: talonarios y CAI son de la web', () => {
    expect(valoresDelEnum('AccionDestino')).toContain('ConfiguracionFacturacion')
    expect(rutaDeAccion({ destino: 'ConfiguracionFacturacion', entidadId: null, etiqueta: 'Cargar talonario' })).toBeNull()
  })

  it('la transferencia del chofer (28) se nombra, es de Cobros y pagos y su foto (destino 14) se abre desde la web', () => {
    expect(avisoDeTipo('TransferenciaDelChofer')?.etiqueta).toBe('Transferencia del chofer a confirmar')
    expect(grupoDeTipo('TransferenciaDelChofer')).toBe('Cobros y pagos')
    expect(valoresDelEnum('AccionDestino')).toContain('FotosDelDia')
    expect(rutaDeAccion({ destino: 'FotosDelDia', entidadId: 'linea-1', etiqueta: 'Ver foto' })).toBeNull()
    expect(rutaDeAccion({ destino: 'FotosDelDia', entidadId: null, etiqueta: 'Ver foto' })).toBeNull()
  })

  it('el viaje sin ubicación (31) se nombra como en la web, con el camión, y es del área Ventas', () => {
    expect(avisoDeTipo('ViajeSinUbicacion')).toEqual({ etiqueta: 'Viaje sin ubicación', Icono: Truck })
    expect(grupoDeTipo('ViajeSinUbicacion')).toBe('Ventas')
    expect(esAvisoFiscal('ViajeSinUbicacion')).toBe(false)
  })

  it('una ficha lleva a su id y sin id no navega', () => {
    expect(rutaDeAccion({ destino: 'Venta', entidadId: 'v-1', etiqueta: 'Ver venta' })).toBe('/ventas/v-1')
    expect(rutaDeAccion({ destino: 'Venta', entidadId: null, etiqueta: 'Ver venta' })).toBeNull()
  })

  it('un destino o tipo que esta versión no conoce no rompe', () => {
    expect(rutaDeAccion({ destino: 'Futuro' as AccionDestino, etiqueta: 'Ver' })).toBeNull()
    expect(rutaDeAccion({ destino: 'constructor' as AccionDestino, etiqueta: 'Ver' })).toBeNull()
    expect(avisoDeTipo('toString')).toBeNull()
    expect(rutaDeAccion(null)).toBeNull()
  })
})

describe('grupoDeTipo', () => {
  it('cada tipo conocido cae en uno de los temas de las preferencias y uno desconocido va a "Otros"', () => {
    for (const tipo of Object.keys(AVISO_POR_TIPO)) expect(GRUPOS_DE_AVISOS).toContain(grupoDeTipo(tipo))
    expect(grupoDeTipo('TipoDeUnaVersionNueva')).toBe('Otros')
    expect(grupoDeTipo('toString')).toBe('Otros')
  })
})

describe('S9: facturación es solo de la web', () => {
  it('los seis tipos fiscales se marcan y el resto no', () => {
    for (const t of ['FiscalSuperaStockReal', 'TalonarioRemitoPorVencer', 'TalonarioRemitoPorAgotarse', 'RemitosSinFacturaAntesDelCierre', 'RemitosEntregadosSinFactura', 'RemitosSinFacturaAlCierre']) {
      expect(esAvisoFiscal(t)).toBe(true)
    }
    for (const t of ['VentaAutorizada', 'ChequePorVencer', 'CajaSinCerrar', 'TipoDesconocido']) expect(esAvisoFiscal(t)).toBe(false)
  })
})

describe('íconos de la maqueta de Avisos', () => {
  it('Presupuesto por vencer usa calendario con reloj y las ventas, escudo', () => {
    const { CalendarClock, ShieldAlert, ShieldX, User } = require('lucide-react-native')
    expect(AVISO_POR_TIPO.PresupuestoPorVencer.Icono).toBe(CalendarClock)
    expect(AVISO_POR_TIPO.VentaPendienteAutorizacion.Icono).toBe(ShieldAlert)
    expect(AVISO_POR_TIPO.VentaRechazadaAutorizacion.Icono).toBe(ShieldX)
    expect(AVISO_POR_TIPO.SocioProvisorioPorVencer.Icono).toBe(User)
  })
})

describe.each(['light', 'dark'] as const)('color por área (%s)', (tema) => {
  it('cada área tiene su color de tema y un fondo del mismo tono; un área desconocida va neutra', () => {
    const c = themeColors[tema]
    const colores = GRUPOS_DE_AVISOS.map((g) => estiloDeGrupo(c, g))
    expect(estiloDeGrupo(c, 'Calendario').color).toBe(c.chip.enCurso.text)
    expect(new Set(colores.map((e) => e.color)).size).toBe(GRUPOS_DE_AVISOS.length)
    colores.forEach((e) => expect(e.fondo).toBe(`${e.color}29`))
    expect(estiloDeGrupo(c, 'Otros')).toEqual({ color: c.text, fondo: c.surfaceAlt })
  })
})
