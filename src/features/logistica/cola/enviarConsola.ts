import { api } from '@/core/api/client'
import { esSinRespuesta } from '@/core/api/errores'
import { TOPE_DE_INTENTOS, avisoDeTope, detieneEnElTope, fallosDelTopeTras } from '@/core/utils/colasSinSenal'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { uploadFotoEntrega } from '@/libs/api-client/media'
import { clasificarFalloEntrega } from '../consola/entrega'
import { cambiarEstado, fijarFotoSubida, leerCola, quitarDeCola, resuelveParada, type AccionEnCola } from './colaConsola'
import { hayReporteEsperando, retieneReporte, siguienteEnSalir } from './llegadas'
import { useHojaRutaGuardada } from '../store/hojaRutaGuardada.store'
import { existeFotoPendiente, uriDeFotoPendiente } from './fotoPendiente'
import { olvidarClaveDeParada, usoDeAccion } from './clavesDeParada'

/**
 * `vacia`: no había nada que mandar; `completa`: se resolvió todo lo que esperaba; `sinSenal`: se cortó, o quedó
 * esperando un "Volver más tarde" que el servidor no pudo tomar: se reintenta después.
 */
export type ResultadoRonda = 'vacia' | 'completa' | 'sinSenal'

interface Dependencias {
  /** Quién está en sesión ahora: `api` manda el token de ese usuario, así que una cola ajena no se manda. */
  sesion?: () => string | undefined
  /** Salió una acción: hay que volver a pedir la hoja de ruta. */
  alEnviar?: (hojaDeRutaId: string) => void
  /** El servidor rechazó una acción y quedó para revisar. */
  alFallar?: (accion: AccionEnCola) => void
}

const URL_HOJA = (hojaDeRutaId: string) => `/api/v1/Logistica/hojas-ruta/${hojaDeRutaId}`

/** The remito photo kept without signal goes up with little signal: it gets more time than the usual 15 s (MR-05). */
export const PLAZO_SUBIDA_FOTO_MS = 60_000

/**
 * Un fallo que no dice nada de la acción: no llegó (sin red, timeout), el servidor no respondió bien (5xx),
 * la sesión venció (401: sale cuando vuelva a entrar) o demasiados pedidos (429). La acción sigue esperando.
 */
function esTransitoria(e: unknown): boolean {
  if (esSinRespuesta(e)) return true
  const status = (e as { status?: unknown } | null)?.status
  if (typeof status !== 'number') return false
  return status === 401 || status === 408 || status === 429 || status >= 500
}

/**
 * Hora en que el chofer resolvió la parada: la del celular al encolar (S6). Una acción guardada con una hora que no
 * se puede escribir como fecha se manda sin ella y el servidor usa la suya. No toca el formato guardado de la cola.
 */
function resueltaEnDe(a: AccionEnCola): { resueltaEn?: string } {
  const fecha = new Date(a.encoladaEn)
  return Number.isNaN(fecha.getTime()) ? {} : { resueltaEn: fecha.toISOString() }
}

function mandar(a: AccionEnCola): Promise<unknown> {
  const resuelta = resueltaEnDe(a)
  const hoja = URL_HOJA(a.hojaDeRutaId)
  switch (a.tipo) {
    case 'entrega': return api.post(`${hoja}/paradas/${a.paradaId}/entregar`, { ...a.cuerpo, ...resuelta })
    case 'cobroParada': return api.post(`${hoja}/paradas-cobro/${a.paradaId}/cobrar`, { ...a.cuerpo, ...resuelta })
    case 'noCobroParada': return api.post(`${hoja}/paradas-cobro/${a.paradaId}/no-cobrada`, { ...a.cuerpo, ...resuelta })
    // As stored, without `resueltaEn`: the time is already in `pasoEn` and the body is the key's fingerprint.
    case 'posponer': return api.post(`${hoja}/${a.deCobro ? 'paradas-cobro' : 'paradas'}/${a.paradaId}/posponer`, a.cuerpo)
    // As stored: `llegoEn` is the time of the tap, however late it goes out.
    case 'llegada': return api.post(`${hoja}/llegadas`, a.cuerpo)
    case 'deshacerLlegada': return api.post(`${hoja}/llegadas/deshacer`, a.cuerpo)
    default: return api.post(`${hoja}/reportar-parada`, { hojaDeRutaId: a.hojaDeRutaId, paradaId: a.paradaId, ...a.cuerpo, ...resuelta })
  }
}

/**
 * The arrivals the server kept, into the saved trip: the mark stays on screen (or leaves) when its action leaves the
 * queue, even if the signal drops before the trip is asked for again. A postponement clears the mark on the server.
 */
function guardarLlegadas(a: AccionEnCola, respuesta: unknown): void {
  const { fijarLlegadas } = useHojaRutaGuardada.getState()
  if (a.tipo === 'posponer') fijarLlegadas(a.hojaDeRutaId, [{ paradaId: a.paradaId, llegadaMarcadaEn: null }])
  else if ((a.tipo === 'llegada' || a.tipo === 'deshacerLlegada') && Array.isArray(respuesta)) fijarLlegadas(a.hojaDeRutaId, respuesta)
}

let enCurso: Promise<ResultadoRonda> | null = null

/**
 * Manda lo que espera, en orden de llegada (FIFO), una por vez. Si se corta la señal deja el resto como estaba.
 * Un rechazo del servidor no se reintenta: la acción queda "para revisar" y la ronda sigue con la próxima. Lo mismo
 * pasa al fallo número `TOPE_DE_INTENTOS` que cuenta para el tope (`fallosDelTopeTras`): deja de trabar a las de atrás.
 * Lo que no resuelve la parada ("Volver más tarde", "¡Llegué!" y su "Deshacer") nunca queda para revisar: si el servidor
 * falla o no contesta a tiempo, la ronda sigue y los reportes salen igual, también el de esa parada; solo lo que tampoco
 * resuelve la parada espera detrás, en orden (`siguienteEnSalir`). Se reintenta en la ronda siguiente; si el servidor lo
 * rechaza o llega al tope, se descarta.
 * Dos rondas a la vez comparten el mismo envío: una acción nunca sale dos veces en paralelo.
 */
export function enviarPendientesConsola(usuarioId: string, deps: Dependencias = {}): Promise<ResultadoRonda> {
  enCurso ??= ronda(usuarioId, deps).finally(() => { enCurso = null })
  return enCurso
}

/**
 * For a report about to go straight to the server: must it wait in the queue instead? On one stop everything reaches the
 * server in order, so an arrival, its undo or a postponement of that stop still waiting goes out first. It is sent here
 * (with signal it takes one request); if there is no way out, or a delivery waits ahead, the report is queued behind it.
 * What the server already failed on, or did not answer in time, is not waited for (`retieneReporte`).
 */
export async function saleDetras(usuarioId: string, paradaId: string, deps: Dependencias = {}): Promise<boolean> {
  if (!retieneReporte(leerCola(usuarioId), paradaId)) return false
  if (hayReporteEsperando(leerCola(usuarioId))) return true
  await enviarPendientesConsola(usuarioId, deps)
  return retieneReporte(leerCola(usuarioId), paradaId)
}

/** El estado guardado de una acción, para comparar (`null`: ya no está en la cola). */
const estadoGuardado = (usuarioId: string, clave: string) =>
  JSON.stringify(leerCola(usuarioId).find((x) => x.clave === clave)?.estado ?? null)

async function ronda(usuarioId: string, deps: Dependencias): Promise<ResultadoRonda> {
  const sesion = deps.sesion ?? (() => useAuthStore.getState().user?.id)
  // Cómo dejó la ronda cada acción que ya resolvió: no se vuelve a mandar salvo que su estado cambie después (Reintentar
  // durante la ronda la vuelve a esperar y sale en esta misma ronda), así ninguna vuelve a salir sola en la misma ronda.
  const resueltas = new Map<string, string>()
  // Se relee la cola en cada vuelta: lo que se encola (o se reintenta) durante la ronda también sale, en orden.
  for (;;) {
    const a = siguienteEnSalir(leerCola(usuarioId), (x) => resueltas.get(x.clave) === JSON.stringify(x.estado))
    if (!a) {
      if (leerCola(usuarioId).some((x) => x.estado.tipo === 'esperando')) return 'sinSenal'
      return resueltas.size ? 'completa' : 'vacia'
    }
    if (sesion() !== usuarioId) return 'sinSenal'
    if (!(await despachar(usuarioId, deps, a))) return 'sinSenal'
    resueltas.set(a.clave, estadoGuardado(usuarioId, a.clave))
  }
}

/**
 * A transient failure (of the delivery or of its photo upload): counts the attempt and keeps it waiting (`false`: the
 * round ends), or at the cap leaves it for review so it does not block the queue (`true`). A postponement only ends the
 * round when nothing else could go out either (no network, session expired), and at the cap it is dropped. So does an arrival
 * or its undo. The count kept here is also what lets the reports of its stop go ahead of it (`retieneReporte`).
 */
function fallaTransitoria(usuarioId: string, deps: Dependencias, a: AccionEnCola, e: unknown): boolean {
  const previo = a.estado.tipo === 'esperando' ? a.estado : undefined
  const intentos = (previo?.intentos ?? 0) + 1
  const fallosDelTope = fallosDelTopeTras(previo?.fallosDelTope, e)
  if (fallosDelTope < TOPE_DE_INTENTOS) {
    cambiarEstado(usuarioId, a.clave, { tipo: 'esperando', intentos, fallosDelTope })
    return !resuelveParada(a) && detieneEnElTope(e)
  }
  if (!resuelveParada(a)) {
    quitarDeCola(usuarioId, a.clave)
    return true
  }
  // Tope: deja de reintentarse sola para no trabar la cola; el chofer la reintenta o la descarta.
  cambiarEstado(usuarioId, a.clave, {
    tipo: 'revisar', mensaje: avisoDeTope('Tocá Reintentar para mandarla de nuevo o Descartar para sacarla del teléfono.'),
  })
  deps.alFallar?.(a)
  return true
}

function paraRevisar(usuarioId: string, deps: Dependencias, a: AccionEnCola, mensaje: string): true {
  cambiarEstado(usuarioId, a.clave, { tipo: 'revisar', mensaje })
  deps.alFallar?.(a)
  return true
}

/**
 * MR-05: a delivery closed without signal carries its remito photo on the phone. It is uploaded first (60 s); its URL is
 * kept in the queued body before the delivery is sent, so a retry never uploads it twice and always sends the same body
 * with the same key. A delivery is never sent without its photo. Returns the action ready to send, or how the round
 * goes on (`false`: cut off, `true`: left for review).
 */
async function conFotoSubida(usuarioId: string, deps: Dependencias, a: AccionEnCola): Promise<AccionEnCola | boolean> {
  if (a.tipo !== 'entrega' || !a.fotoRemitoPendiente || a.cuerpo.evidenciaUrl) return a
  if (!(await existeFotoPendiente(a.fotoRemitoPendiente))) {
    return paraRevisar(usuarioId, deps, a,
      'No se encontró la foto del remito en el teléfono: descartala y volvé a reportar la entrega con una foto nueva.')
  }
  let url: string
  try {
    url = await uploadFotoEntrega(uriDeFotoPendiente(a.fotoRemitoPendiente), { plazoMs: PLAZO_SUBIDA_FOTO_MS })
  } catch (e) {
    if (esTransitoria(e)) return fallaTransitoria(usuarioId, deps, a, e)
    return paraRevisar(usuarioId, deps, a, mensajeDelServidor(e, 'No se pudo subir la foto del remito.'))
  }
  fijarFotoSubida(usuarioId, a.clave, url)
  return { ...a, cuerpo: { ...a.cuerpo, evidenciaUrl: url } }
}

/** S9: lo que dice una entrega (o un "No pude entregar") guardada sin señal cuando la parada ya tenía otro resultado. */
export const PARADA_CON_OTRO_RESULTADO =
  'Esta parada ya tenía un resultado cargado y lo que guardaste en el teléfono no se mandó. Mirá en el viaje cómo quedó: si falta algo, avisale a la oficina. Después tocá Descartar.'

/** Manda una acción y guarda cómo quedó. `false`: se cortó (sigue esperando) y la ronda termina. */
async function despachar(usuarioId: string, deps: Dependencias, pendiente: AccionEnCola): Promise<boolean> {
  const a = await conFotoSubida(usuarioId, deps, pendiente)
  if (typeof a === 'boolean') return a
  let respuesta: unknown
  try {
    respuesta = await mandar(a)
  } catch (e) {
    if (esTransitoria(e)) return fallaTransitoria(usuarioId, deps, a, e)
    // Un "Volver más tarde" rechazado (la parada ya se reportó, el viaje ya no está en curso, el servidor todavía no
    // tiene la ruta) ya no le sirve a nadie: se descarta sin molestar al chofer y se vuelve a pedir la hoja.
    if (!resuelveParada(a)) {
      quitarDeCola(usuarioId, a.clave)
      deps.alEnviar?.(a.hojaDeRutaId)
      return true
    }
    // The key is spent (held with another body, or used on another stop): the stop's next report gets a new one,
    // otherwise re-reporting offline would resend the same key and land here again (RED-08). Safe: the server
    // resolves a stop only once, so a new key cannot record it twice.
    const codigo = (e as { codigo?: string } | null)?.codigo
    const uso = usoDeAccion(a)
    if (uso && (codigo === 'ClaveIdempotenciaConOtroCuerpo' || codigo === 'Duplicado')) olvidarClaveDeParada(usuarioId, uso, a.clave)
    // S9: un 409 nunca cuenta como enviada. Una repetición de verdad (misma clave, mismo cuerpo) el servidor la contesta
    // con éxito: acá la parada la resolvió otro reporte y lo que cargó el chofer no está. Queda para revisar, nunca se borra.
    const conOtroResultado = (a.tipo === 'entrega' || a.tipo === 'noEntrega') && clasificarFalloEntrega(e).tipo === 'yaRegistrada'
    if (conOtroResultado) deps.alEnviar?.(a.hojaDeRutaId)
    return paraRevisar(usuarioId, deps, a, conOtroResultado ? PARADA_CON_OTRO_RESULTADO : mensajeDelServidor(e, 'El servidor rechazó el reporte.'))
  }
  guardarLlegadas(a, respuesta)
  quitarDeCola(usuarioId, a.clave)
  deps.alEnviar?.(a.hojaDeRutaId)
  return true
}
