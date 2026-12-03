import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/features/auth/store/auth.store'

/** Clave de idempotencia de una operación (forward-system): única por intento del usuario, < 200 caracteres. */
export const nuevaClaveIdempotencia = () =>
  `mobile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`

const MAX_INTENTOS = 50
/** Vigencia de una clave guardada en el teléfono: el servidor la retiene 30 días; acá alcanza una semana. */
const VIGENCIA_MS = 7 * 24 * 60 * 60_000

type Guardadas = Record<string, { clave: string; en: number }>

function leerGuardadas(lista: string): Guardadas {
  try {
    const v: unknown = JSON.parse(storage.getString(lista) ?? '{}')
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {}
    const buenas: Guardadas = {}
    for (const [uso, x] of Object.entries(v as Record<string, unknown>)) {
      const g = x as { clave?: unknown; en?: unknown } | null
      if (typeof g?.clave === 'string' && g.clave && typeof g.en === 'number') buenas[uso] = { clave: g.clave, en: g.en }
    }
    return buenas
  } catch {
    return {}
  }
}

function escribirGuardadas(lista: string, guardadas: Guardadas): void {
  if (Object.keys(guardadas).length === 0) storage.remove(lista)
  else storage.set(lista, JSON.stringify(guardadas))
}

/**
 * Claves de idempotencia guardadas en el MMKV cifrado del teléfono, no en memoria (RED-08, MR-02): si la app se cierra
 * tras un intento sin respuesta, el reintento sale con la misma clave y el servidor no lo graba dos veces.
 *
 * `lista` es la clave del almacén (una por usuario, por ejemplo `consola-claves:{usuarioId}`); `uso`, para qué es la
 * clave dentro de la lista. La clave se guarda ANTES de devolverla. Lo que nadie olvidó vence a los 7 días y se limpia
 * al guardar otra. `tope` acota la lista (se va la más vieja). `nueva` genera la clave (los tests la fijan).
 */
export function claveGuardada(
  lista: string,
  uso: string,
  { ahora = Date.now(), nueva = nuevaClaveIdempotencia, tope }: { ahora?: number; nueva?: () => string; tope?: number } = {},
): string {
  const guardadas = leerGuardadas(lista)
  const ya = guardadas[uso]
  if (ya && ahora - ya.en < VIGENCIA_MS) return ya.clave
  const vigentes = Object.entries(guardadas).filter(([u, g]) => u !== uso && ahora - g.en < VIGENCIA_MS)
  const clave = nueva()
  const conLaNueva = [...vigentes, [uso, { clave, en: ahora }] as const]
  escribirGuardadas(lista, Object.fromEntries(tope === undefined ? conLaNueva : conLaNueva.slice(-tope)))
  return clave
}

/**
 * La operación terminó (o la clave ya no sirve): lo próximo para ese uso sale con otra clave.
 * Con `soloSi`, solo se olvida esa clave: una más nueva guardada para el mismo uso se queda.
 */
export function olvidarClaveGuardada(lista: string, uso: string, soloSi?: string): void {
  const guardadas = leerGuardadas(lista)
  if (!(uso in guardadas)) return
  if (soloSi !== undefined && guardadas[uso].clave !== soloSi) return
  delete guardadas[uso]
  escribirGuardadas(lista, guardadas)
}

/**
 * Huella corta del cuerpo para guardarla en el teléfono: el cuerpo (montos, referencias) no se guarda en claro y la
 * lista no crece con cuerpos largos. Dos hashes de 53 bits (cyrb53) con semillas distintas: un choque entre dos
 * cuerpos vivos de un mismo usuario y alta es despreciable y, si pasara, el servidor responde 409 (misma clave con
 * otro cuerpo): nunca graba dos veces.
 */
function huellaCorta(texto: string): string {
  const cyrb53 = (semilla: number) => {
    let h1 = 0xdeadbeef ^ semilla
    let h2 = 0x41c6ce57 ^ semilla
    for (let i = 0; i < texto.length; i++) {
      const c = texto.charCodeAt(i)
      h1 = Math.imul(h1 ^ c, 2654435761)
      h2 = Math.imul(h2 ^ c, 1597334677)
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
  }
  return `${cyrb53(0)}.${cyrb53(1)}`
}

/**
 * MR-02: hasta que cada alta tuvo su nombre, todas guardaban en la lista sin nombre (`idempotencia:{usuarioId}:`). Un
 * intento sin respuesta guardado ahí antes de actualizar la app tiene que reintentarse con SU clave, no con una nueva
 * (sería un cobro doble): si la lista nueva no tiene esa huella, se la trae de la vieja y se la saca de ahí.
 * Primero se escribe la nueva y después se saca de la vieja: si la app muere entre las dos escrituras la clave sigue en
 * la nueva (y el `uso in nuevas` de arriba no la vuelve a traer); al revés se perdería.
 */
function heredarDeLaListaSinNombre(lista: string, listaSinNombre: string, uso: string, ahora: number): void {
  if (lista === listaSinNombre) return
  const nuevas = leerGuardadas(lista)
  if (uso in nuevas) return
  const vieja = leerGuardadas(listaSinNombre)[uso]
  if (!vieja) return
  if (ahora - vieja.en < VIGENCIA_MS) escribirGuardadas(lista, { ...nuevas, [uso]: vieja })
  olvidarClaveGuardada(listaSinNombre, uso)
}

/**
 * Una clave por intento del usuario, para las llamadas que no la guardan en un formulario propio.
 *
 * - `paraCuerpo(cuerpo, ruta)` devuelve SIEMPRE la misma clave mientras el cuerpo (sin la clave) y la ruta (el id que va en la URL y no en
 *   el cuerpo; el servidor lo cuenta como parte del cuerpo) sea el mismo: un doble toque, un reintento tras un corte de red o un reenvío de la cola mandan la misma
 *   clave y el servidor devuelve lo ya grabado. Si el usuario editó el formulario tras un error el cuerpo cambió: es
 *   otro intento y sale otra clave, porque el servidor responde 409 a la misma clave con otro cuerpo.
 * - `terminar(cuerpo)` se llama al terminar bien (o al empezar otra operación): lo que venga después con el mismo cuerpo es
 *   otra operación. También descarta la clave de la lista sin nombre, aunque no se haya pedido con `paraCuerpo`.
 * - Cada cuerpo tiene su clave: dos operaciones distintas a la par (dos compras) no se pisan.
 *
 * Con sesión, la clave se guarda en el MMKV cifrado del usuario (`idempotencia:{usuarioId}:{nombre}`, MR-02): si el
 * sistema mata la app tras un intento sin respuesta, el reintento al reabrir manda la misma clave. Vence a los 7 días
 * y cerrar sesión no la borra (como las colas). `nombre` (obligatorio) separa las altas: cada una tiene su lista y su tope, y dos con el mismo cuerpo no comparten clave.
 * Sin sesión (no debería haber altas) queda solo en memoria, nunca en una lista compartida.
 */
export function crearIntento(nombre: string) {
  const enMemoria = new Map<string, string>()
  const huella = (cuerpo: unknown, ruta: string) => JSON.stringify([ruta, cuerpo])
  const usuario = (): string | undefined => useAuthStore.getState().user?.id
  const listaDelUsuario = (): string | null => {
    const usuarioId = usuario()
    return usuarioId ? `idempotencia:${usuarioId}:${nombre}` : null
  }
  return {
    paraCuerpo(cuerpo: unknown, ruta = ''): string {
      const h = huella(cuerpo, ruta)
      const lista = listaDelUsuario()
      if (lista) {
        heredarDeLaListaSinNombre(lista, `idempotencia:${usuario()}:`, huellaCorta(h), Date.now())
        return claveGuardada(lista, huellaCorta(h), { tope: MAX_INTENTOS })
      }
      const guardada = enMemoria.get(h)
      if (guardada) return guardada
      const nueva = nuevaClaveIdempotencia()
      enMemoria.set(h, nueva)
      if (enMemoria.size > MAX_INTENTOS) enMemoria.delete(enMemoria.keys().next().value as string)
      return nueva
    },
    terminar(cuerpo: unknown, ruta = '') {
      const h = huella(cuerpo, ruta)
      enMemoria.delete(h)
      const lista = listaDelUsuario()
      if (!lista) return
      olvidarClaveGuardada(lista, huellaCorta(h))
      // «Otro cobro» termina sin haber pedido la clave: si la de la lista sin nombre (MR-02) quedara, el próximo
      // `paraCuerpo` la heredaría y el servidor tomaría el cobro nuevo por el anterior.
      olvidarClaveGuardada(`idempotencia:${usuario()}:`, huellaCorta(h))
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
