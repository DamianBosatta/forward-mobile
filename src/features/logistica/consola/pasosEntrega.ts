import { formatImporte } from '@/core/ui/fw/formatImporte'
import { leerNumero } from '@/core/utils/numero'
import { redondear2 } from '@/libs/reglas/dinero'
import { armarLinea, cantidadesDevueltas, montoDeLinea, montoValidoDeLinea, type LineaCobroForm } from './entrega'

/**
 * Los pasos de la entrega del chofer (lienzo de entrega, láminas chofer-03 a chofer-05): devolución,
 * cobro y cerrar la entrega. "Llegué" es el paso 1 y vive afuera. La firma (foto del remito firmado) y el
 * receptor se piden al cerrar (S8). Cada regla de "Continuar" vive acá y devuelve el motivo por el que está apagado;
 * `armarEntrega` sigue siendo quien arma el cuerpo, con las mismas validaciones de siempre.
 */
export type Paso = 'devolucion' | 'cobro' | 'confirmar'

export const PASOS: readonly Paso[] = ['devolucion', 'cobro', 'confirmar']

/**
 * "Paso 2 de 4": llegué (1) + devolución (2) + cobro (3) + confirmar (4). Con "No, todo bien" el chofer igual pasó
 * por la pregunta de devolución, así que el total y el número de cada paso no cambian a mitad de la parada.
 */
export function posicionDePaso(paso: Paso): { numero: number; total: number } {
  return { numero: PASOS.indexOf(paso) + 2, total: PASOS.length + 1 }
}

/** Paso de devolución: hay que haber elegido, y si devuelve, cargar algo válido (renglones sueltos y/o líneas con fragancias). */
export function razonDevolucionPaso(
  hayDevolucion: boolean | null, valores: Record<string, string>, disponibles: Record<string, number>,
  porLinea?: Record<string, string>, topesLinea?: Record<string, number>,
): string | null {
  if (hayDevolucion === null) return 'Elegí si hay devolución'
  return hayDevolucion ? razonDevolucion(valores, disponibles, porLinea, topesLinea) : null
}

/**
 * Quién recibió es opcional (S15, dueño 05-11): solo frenan la foto del remito exigida y una foto subiendo. La foto
 * sacada sin señal y guardada en el teléfono (`remitoLocal`, MR-05) cuenta como sacada: se sube sola desde la cola.
 */
export function razonConfirmar(ctx: {
  exigeFotoRemito: boolean; remitoUrl: string | null; subiendo: boolean; sinCobro?: boolean; remitoLocal?: string | null
}): string | null {
  if (ctx.subiendo) return 'Subiendo la foto: esperá un momento'
  if ((ctx.exigeFotoRemito || ctx.sinCobro) && !ctx.remitoUrl && !ctx.remitoLocal) return 'Falta la foto del remito'
  return null
}

/** Al menos un producto o línea, y nada que el servidor rechace seguro (mismos textos que `armarEntrega`). */
export function razonDevolucion(
  valores: Record<string, string>, disponibles: Record<string, number>,
  porLinea: Record<string, string> = {}, topesLinea: Record<string, number> = {},
): string | null {
  const sueltos = cantidadesDevueltas(valores, disponibles)
  if ('error' in sueltos) return sueltos.error
  const lineas = cantidadesDevueltas(porLinea, topesLinea)
  if ('error' in lineas) return lineas.error
  return sueltos.cantidades.length + lineas.cantidades.length > 0 ? null : 'Indicá qué devuelve'
}

const centavos = (n: number) => Math.round(redondear2(n) * 100)

/**
 * Sin cobro de dinero (07-11, dueño 08-11): no se cargó ninguna línea con monto ("No paga", S8). Entonces la foto
 * del remito firmado es obligatoria para cerrar la entrega.
 */
export function sinCobroDeDinero(lineas: LineaCobroForm[]): boolean {
  return totalRepartido(lineas) <= 0
}

/** Suma de las líneas con monto válido. */
export function totalRepartido(lineas: LineaCobroForm[]): number {
  return lineas.reduce((t, l) => {
    const m = montoValidoDeLinea(l)
    return m != null ? t + m : t
  }, 0)
}

export interface ContextoCobro {
  lineas: LineaCobroForm[]
  /** Lo que hay que cobrar en la parada (lo decide el servidor), si lo manda. */
  aCobrar: number | null
  hayDevolucion: boolean
  subiendo: boolean
}

/**
 * Si el cobro se compara con "A cobrar hoy" y cómo. Sin importe del servidor no se compara. Solo avisa, nunca frena (decisión del dueño, 22-10):
 * lo que sobra va a la deuda más vieja y lo que falta lo valida el servidor. Con devolución, que falte es
 * lo esperado (lo descuenta el servidor): no se avisa. Lo que falta queda como deuda.
 */
export function comparacionDeCobro(c: ContextoCobro): { total: number; resto: number; avisaSobra: boolean; avisaFalta: boolean } | null {
  if (c.aCobrar == null || c.lineas.length === 0) return null
  const total = c.aCobrar
  const resto = (centavos(total) - centavos(totalRepartido(c.lineas))) / 100
  return { total, resto, avisaSobra: resto < 0, avisaFalta: resto > 0 && !c.hayDevolucion }
}

/**
 * "Sobran $ X" para mostrar en rojo; no impide continuar. Sin vuelto (S8), lo que sobra viaja con el cobro y el
 * servidor lo deja a favor en la cuenta del cliente. Lo que falta no es un error: queda en la cuenta (`faltaACuenta`).
 */
export function avisoDeCobro(c: ContextoCobro): string | null {
  const cmp = comparacionDeCobro(c)
  return cmp?.avisaSobra ? `Sobran ${formatImporte(-cmp.resto)}` : null
}

/**
 * Cobrar más del doble de lo que hay que cobrar casi siempre es un dedo de más (150000 en vez de 1500): antes de seguir
 * se pide confirmar. Solo si el servidor manda el importe; el aviso "Sobran" no cambia (F700).
 */
export function cobroMuyDeMas(c: ContextoCobro): boolean {
  if (c.aCobrar == null || c.aCobrar <= 0 || c.hayDevolucion) return false
  return centavos(totalRepartido(c.lineas)) > 2 * centavos(c.aCobrar)
}

/** Lo que falta cobrar y queda como deuda en la cuenta corriente (chofer-04--mixto); `null` si no falta o no se compara. */
export function faltaACuenta(c: ContextoCobro): number | null {
  const cmp = comparacionDeCobro(c)
  return cmp?.avisaFalta ? cmp.resto : null
}

export function razonCobro(c: ContextoCobro): string | null {
  if (c.subiendo) return 'Subiendo la foto: esperá un momento'
  for (const [i, l] of c.lineas.entries()) {
    const r = armarLinea(l, i + 1)
    if ('error' in r) return r.error
  }
  return null
}
