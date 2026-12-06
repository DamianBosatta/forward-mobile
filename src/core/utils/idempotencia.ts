import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/features/auth/store/auth.store'

/** Clave de idempotencia de una operación (forward-system): única por intento del usuario, < 200 caracteres. */
export const nuevaClaveIdempotencia = () =>
  `mobile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`

const MAX_INTENTOS = 50
/** Una clave de plata guardada en el teléfono vale 24 h: después, el mismo cuerpo es otra operación. */
export const VIGENCIA_INTENTO_MS = 24 * 60 * 60_000

/** Claves guardadas en el MMKV cifrado del teléfono: `uso → { clave, en }` (`en`: cuándo se creó, en ms). */
export type ClavesGuardadas = Record<string, { clave: string; en: number }>

/** Lo guardado bajo `lista`; lo ilegible no se usa (sale una clave nueva, nunca una que no sabemos de dónde vino). */
export function leerClavesGuardadas(lista: string): ClavesGuardadas {
  try {
    const v: unknown = JSON.parse(storage.getString(lista) ?? '{}')
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {}
    const buenas: ClavesGuardadas = {}
    for (const [uso, x] of Object.entries(v as Record<string, unknown>)) {
      const g = x as { clave?: unknown; en?: unknown } | null
      if (typeof g?.clave === 'string' && g.clave && typeof g.en === 'number') buenas[uso] = { clave: g.clave, en: g.en }
    }
    return buenas
  } catch {
    return {}
  }
}

/** Guarda la lista; vacía, borra la entrada del MMKV. */
export function escribirClavesGuardadas(lista: string, guardadas: ClavesGuardadas): void {
  if (Object.keys(guardadas).length === 0) storage.remove(lista)
  else storage.set(lista, JSON.stringify(guardadas))
}

/**
 * Una clave por intento del usuario, para las llamadas que no la guardan en un formulario propio.
 *
 * - `paraCuerpo(cuerpo, ruta)` devuelve SIEMPRE la misma clave mientras el cuerpo (sin la clave) y la ruta (el id que va en la URL y no en
 *   el cuerpo; el servidor lo cuenta como parte del cuerpo) sea el mismo: un doble toque, un reintento tras un corte de red o un reenvío de la cola mandan la misma
 *   clave y el servidor devuelve lo ya grabado. Si el usuario editó el formulario tras un error el cuerpo cambió: es
 *   otro intento y sale otra clave, porque el servidor responde 409 a la misma clave con otro cuerpo.
 * - `terminar(cuerpo)` se llama al terminar bien: lo que venga después con el mismo cuerpo es otra operación.
 * - Cada cuerpo tiene su clave: dos operaciones distintas a la par (dos compras) no se pisan.
 *
 * Con `nombre` (las operaciones de plata: cobro, gasto, movimiento interno, compras, abrir caja; MF-01) las claves se
 * guardan en el MMKV cifrado, una lista por usuario y operación (`idempotencia:<usuario>:<nombre>`): si la app se cierra
 * después de un POST que llegó pero cuya respuesta se perdió, el reintento al volver sale con la misma clave y el servidor
 * no lo graba dos veces. Lo que nadie terminó vence a las 24 h. Sin nombre o sin sesión, la clave vive en memoria como antes.
 */
export function crearIntento(nombre?: string) {
  const enMemoria = new Map<string, string>()
  const huella = (cuerpo: unknown, ruta: string) => JSON.stringify([ruta, cuerpo])
  /** La lista del usuario de AHORA: se lee en cada llamada porque el intento se crea al cargar el módulo, antes del login. */
  const listaEnDisco = (): string | null => {
    if (!nombre) return null
    const usuarioId = useAuthStore.getState().user?.id
    return usuarioId ? `idempotencia:${usuarioId}:${nombre}` : null
  }
  const guardarEnMemoria = (h: string, clave: string) => {
    enMemoria.set(h, clave)
    if (enMemoria.size > MAX_INTENTOS) enMemoria.delete(enMemoria.keys().next().value as string)
  }
  /** Guarda `h → entrada` con las vigentes, las más nuevas primero, dejando lugar para la nueva. */
  const guardarEnDisco = (lista: string, guardadas: ClavesGuardadas, h: string, entrada: ClavesGuardadas[string], ahora: number) => {
    const vigentes = Object.entries(guardadas)
      .filter(([uso, g]) => uso !== h && ahora - g.en < VIGENCIA_INTENTO_MS)
      .sort(([, a], [, b]) => b.en - a.en)
      .slice(0, MAX_INTENTOS - 1)
    escribirClavesGuardadas(lista, { ...Object.fromEntries(vigentes), [h]: entrada })
  }
  return {
    paraCuerpo(cuerpo: unknown, ruta = '', ahora = Date.now()): string {
      const h = huella(cuerpo, ruta)
      const lista = listaEnDisco()
      if (!lista) {
        const guardada = enMemoria.get(h)
        if (guardada) return guardada
        const nueva = nuevaClaveIdempotencia()
        guardarEnMemoria(h, nueva)
        return nueva
      }
      const guardadas = leerClavesGuardadas(lista)
      const ya = guardadas[h]
      if (ya && ahora - ya.en < VIGENCIA_INTENTO_MS) return ya.clave
      const nueva = nuevaClaveIdempotencia()
      // Se guarda ANTES de devolverla: si la app muere con el POST en vuelo, la clave ya está en el teléfono.
      guardarEnDisco(lista, guardadas, h, { clave: nueva, en: ahora }, ahora)
      return nueva
    },
    /**
     * `cuerpo` sale con una `clave` que ya existe (la de un envío anterior que el usuario editó: el cobro con la pantalla
     * abierta conserva la clave del primer envío). Se guarda ANTES de mandarlo, como en `paraCuerpo`: si la app muere
     * con este POST en vuelo, al volver `paraCuerpo(cuerpo)` devuelve esa misma clave y no otra (MF-01). Vence junto con
     * la clave a la que apunta; `terminar(cuerpo)` lo descarta.
     */
    asociar(cuerpo: unknown, clave: string, ruta = '', ahora = Date.now()): void {
      const h = huella(cuerpo, ruta)
      const lista = listaEnDisco()
      if (!lista) return guardarEnMemoria(h, clave)
      const guardadas = leerClavesGuardadas(lista)
      const desde = Object.values(guardadas).find(g => g.clave === clave)?.en ?? ahora
      guardarEnDisco(lista, guardadas, h, { clave, en: desde }, ahora)
    },
    terminar(cuerpo: unknown, ruta = '') {
      const h = huella(cuerpo, ruta)
      enMemoria.delete(h)
      const lista = listaEnDisco()
      if (!lista) return
      const guardadas = leerClavesGuardadas(lista)
      if (!(h in guardadas)) return
      delete guardadas[h]
      escribirClavesGuardadas(lista, guardadas)
    },
  }
}
export type Intento = ReturnType<typeof crearIntento>

/**
 * Manda `cuerpo` con la clave del intento. Si sale bien, el intento termina (la próxima vez es otra clave); si falla
 * (red, 4xx, 5xx) la clave queda: el servidor no guarda los fallos, así que reintentar con la misma es seguro.
 */
export async function conClave<C extends object, R>(
  intento: Intento,
  cuerpo: C,
  enviar: (conClave: C & { claveIdempotencia: string }) => Promise<R>,
  ruta = '',
): Promise<R> {
  const respuesta = await enviar({ ...cuerpo, claveIdempotencia: intento.paraCuerpo(cuerpo, ruta) })
  intento.terminar(cuerpo, ruta)
  return respuesta
}
