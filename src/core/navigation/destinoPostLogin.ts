/**
 * MA-07 (auditoría 10): la pantalla protegida a la que se quiso entrar (un deep link, o la pantalla donde venció la
 * sesión) se guarda antes de mandar a /login y el ingreso vuelve a ella. Vive en memoria: una app que se cierra
 * vuelve a empezar en Inicio. No cambia quién puede ver qué: la guarda de rutas decide igual al llegar a la pantalla.
 */

let destino: string | null = null
/** El último cierre lo eligió la persona: la pantalla donde estaba no es "adonde quería ir" para quien entre después. */
let cierreManual = false

/** Solo rutas internas de la app. Nunca el propio ingreso, ni algo que el navegador lea como otro sitio (`//x`, `http:`). */
function esRutaInterna(ruta: unknown): ruta is string {
  if (typeof ruta !== 'string' || !ruta.startsWith('/') || ruta.startsWith('//') || ruta.includes('\\')) return false
  const camino = ruta.split(/[?#]/)[0]
  return camino !== '/login' && !camino.startsWith('/login/')
}

type Parametros = Record<string, string | string[] | undefined>

/** `/ventas/abc` + `{ tab: 'x' }` → `/ventas/abc?tab=x`. */
export function rutaConParametros(ruta: string, parametros: Parametros = {}): string {
  const consulta = new URLSearchParams()
  for (const [clave, valor] of Object.entries(parametros)) {
    for (const v of Array.isArray(valor) ? valor : valor === undefined ? [] : [valor]) consulta.append(clave, v)
  }
  const texto = consulta.toString()
  return texto ? `${ruta}?${texto}` : ruta
}

/** La guarda lo llama al mandar a /login. Una ruta que no sirve (o un cierre manual reciente) no deja destino. */
export function guardarDestino(ruta: string): void {
  if (cierreManual || !esRutaInterna(ruta)) return
  destino = ruta
}

/** `cerrarSesion` sin `forzado`: la persona salió; lo que quedó guardado no es para quien entre después. */
export function marcarCierreManual(): void {
  cierreManual = true
  destino = null
}

/** El ingreso lo pide una vez, al entrar: devuelve el destino (si lo hay) y deja todo en blanco para el próximo. */
export function tomarDestino(): string | null {
  const ruta = destino
  destino = null
  cierreManual = false
  return ruta
}
