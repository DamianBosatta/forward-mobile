import { esFallaDeRed } from '@/core/api/errores'
import { storage } from '@/core/utils/storage'
import { logger } from '@/core/utils/logger'

/**
 * Tope de fallos seguidos de una acción guardada sin señal (consola del chofer y ventas sin señal) que llegaron al
 * servidor o se colgaron en el camino (`detieneEnElTope`). Al llegar, la acción deja de reintentarse sola y queda para
 * revisar con un aviso: no traba la cola y el usuario decide (Reintentar con la misma clave, o Descartar). Con la
 * espera de `esperaDeReintento` (15 s, duplicando hasta 10 min) son unos 25 minutos con señal sin que el pedido
 * llegue. Los fallos sin red o con la sesión vencida no suman. Valor provisorio: el dueño no fijó uno.
 */
export const TOPE_DE_INTENTOS = 8

/** El aviso que queda en la acción detenida por el tope. */
export const avisoDeTope = (siguiente: string) =>
  `No salió después de ${TOPE_DE_INTENTOS} intentos y dejó de reintentarse sola. ${siguiente}`

/**
 * ¿Este fallo puede detener la acción por el tope? Sin red (el pedido no salió) o con la sesión vencida (401) no: nada
 * de la cola llega, así que detenerla no destraba a las de atrás y solo le saca el envío automático al volver la señal.
 * Sí cuentan los que llegaron al servidor o se colgaron en el camino (timeout, 5xx, 408, 429).
 */
export function detieneEnElTope(e: unknown): boolean {
  return !esFallaDeRed(e) && (e as { status?: unknown } | null)?.status !== 401
}

/**
 * La cuenta del tope después de este fallo transitorio: suma uno solo si `detieneEnElTope`. Va en su propio campo
 * (`fallosDelTope`), aparte de `intentos`, que sigue contando todos los fallos como antes: una cola guardada por una
 * versión anterior trae `intentos` altos por los fallos sin red y no tiene este campo, así que arranca de cero en vez de
 * detenerse en su primer 5xx, y la versión anterior lee la cola nueva sin problema. Un valor ilegible cuenta como cero.
 */
export function fallosDelTopeTras(previos: unknown, e: unknown): number {
  const antes = typeof previos === 'number' && Number.isFinite(previos) && previos > 0 ? previos : 0
  return antes + (detieneEnElTope(e) ? 1 : 0)
}

/** Dónde queda lo ilegible de una cola: al lado de la cola, con el mismo nombre más `:rotas`. */
const claveDeRotas = (claveDeCola: string) => `${claveDeCola}:rotas`

function leerRotas(claveDeCola: string): unknown[] {
  try {
    const p: unknown = JSON.parse(storage.getString(claveDeRotas(claveDeCola)) ?? '[]')
    return Array.isArray(p) ? p : []
  } catch {
    return []
  }
}

/**
 * Antes de pisar una cola guardada sin señal (ventas, consola del chofer, posiciones del GPS: MR-04), lo que no se
 * puede leer (texto roto o entradas inválidas) se guarda aparte en `{clave}:rotas` y se avisa: la cola sigue andando
 * con lo válido y lo roto queda para revisarlo, en vez de perderse en silencio. `nombre` encabeza el aviso del log.
 */
export function respaldarLoRoto(claveDeCola: string, esValida: (v: unknown) => boolean, nombre: string): void {
  const texto = storage.getString(claveDeCola)
  if (texto === undefined) return
  let rotas: unknown[]
  try {
    const lista: unknown = JSON.parse(texto)
    rotas = Array.isArray(lista) ? lista.filter((v) => !esValida(v)) : [texto]
  } catch {
    rotas = [texto]
  }
  if (rotas.length === 0) return
  // Un respaldo anterior también roto se reemplaza.
  storage.set(claveDeRotas(claveDeCola), JSON.stringify([...leerRotas(claveDeCola), ...rotas]))
  logger.warn(`${nombre}: se respaldaron entradas ilegibles`, { cantidad: rotas.length })
}

/** Cuántas entradas de esa cola se respaldaron por ilegibles (para el aviso "N acciones que no se pudieron leer"). */
export const cantidadDeRotas = (claveDeCola: string): number => leerRotas(claveDeCola).length
