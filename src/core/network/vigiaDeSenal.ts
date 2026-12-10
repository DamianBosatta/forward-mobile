import { focusManager, onlineManager } from '@tanstack/react-query'
import { observarLecturas, sondearSenal } from '@/core/api/client'
import { haySenalDebil, ponerSenalDebil } from './senalDebil'

/**
 * Cuánto puede quedar una lectura sin respuesta antes de avisar "señal débil". El servidor contesta el 99 % en 0,31 s
 * (09-12-2026): 4 s es más de diez veces eso, y lejos de los ~30 s que hoy tarda una pantalla en rendirse.
 */
export const SENAL_DEBIL_MS = 4_000
/** A mitad del plazo se le pregunta al servidor si está; la otra mitad es lo que tiene para contestar. */
const MITAD_MS = SENAL_DEBIL_MS / 2
/** Cada cuánto se vuelve a preguntar mientras la señal sigue débil o una lectura sigue sin respuesta. */
const REVISAR_MS = 5_000
/** Tras la primera respuesta buena, cuándo se pide la segunda que confirma que la señal volvió. */
const CONFIRMAR_MS = 1_000

/**
 * Mira las lecturas en curso y decide si la señal está débil.
 *
 * - Sube: una lectura no contesta Y el sondeo a `/health` tampoco. Un endpoint lento solo no alcanza: ahí el sondeo contesta.
 * - Baja: dos respuestas rápidas seguidas, la segunda pedida después de recibir la primera. Una sola puede ser un pozo de
 *   suerte, y el aviso parpadearía.
 * - Sin red o en segundo plano no mira nada; al volver, cuenta de nuevo.
 */
export function vigilarSenal(): () => void {
  /** Lecturas en curso → cuándo le toca a cada una que se le pregunte al servidor. */
  const pendientes = new Map<symbol, number>()
  let reloj: ReturnType<typeof setTimeout> | undefined
  /** Cambia cada vez que lo que se estaba esperando deja de valer: un sondeo de una tanda vieja no decide nada. */
  let tanda = 0
  let sondeando = false
  let ultimaRespuesta = 0
  let proximoSondeo = 0
  /** Cuándo llegó la primera respuesta buena desde que la señal está débil. */
  let primeraBuena: number | null = null

  const mirando = () => onlineManager.isOnline() && focusManager.isFocused()

  const programar = () => {
    clearTimeout(reloj)
    if (!mirando() || sondeando) return
    const cuando = haySenalDebil() ? proximoSondeo : Math.min(...pendientes.values())
    if (Number.isFinite(cuando)) reloj = setTimeout(sondear, Math.max(0, cuando - Date.now()))
  }

  const posponerPendientes = (ms: number) => {
    for (const id of pendientes.keys()) pendientes.set(id, Date.now() + ms)
  }

  const ponerDebil = (valor: boolean) => {
    primeraBuena = null
    proximoSondeo = Date.now() + REVISAR_MS
    posponerPendientes(valor ? REVISAR_MS : MITAD_MS)
    ponerSenalDebil(valor)
  }

  const anotarRespuesta = (desde: number) => {
    ultimaRespuesta = Date.now()
    if (!haySenalDebil() || ultimaRespuesta - desde >= MITAD_MS) return
    if (primeraBuena === null) {
      primeraBuena = ultimaRespuesta
      proximoSondeo = ultimaRespuesta + CONFIRMAR_MS
    } else if (desde >= primeraBuena) {
      ponerDebil(false)
    }
  }

  async function sondear() {
    if (!mirando() || sondeando) return
    clearTimeout(reloj)
    sondeando = true
    const mia = tanda
    const desde = Date.now()
    proximoSondeo = desde + REVISAR_MS
    const contesto = await sondearSenal(MITAD_MS)
    if (mia !== tanda) return
    sondeando = false
    posponerPendientes(REVISAR_MS)
    if (contesto) anotarRespuesta(desde)
    else if (haySenalDebil()) primeraBuena = null
    else if (ultimaRespuesta < desde) ponerDebil(true)
    programar()
  }

  /** Lo que se esperaba ya no vale (sin red, segundo plano, o se volvió de ahí): se cuenta de nuevo desde ahora. */
  const empezarDeNuevo = () => {
    tanda += 1
    sondeando = false
    primeraBuena = null
    proximoSondeo = Date.now()
    posponerPendientes(MITAD_MS)
    if (!onlineManager.isOnline()) ponerSenalDebil(false)
    programar()
  }

  const bajas = [
    observarLecturas(() => {
      const id = Symbol('lectura')
      const desde = Date.now()
      pendientes.set(id, desde + MITAD_MS)
      programar()
      return (fin) => {
        pendientes.delete(id)
        if (fin === 'respondio') anotarRespuesta(desde)
        if (fin === 'sinRespuesta') {
          if (haySenalDebil()) primeraBuena = null
          else void sondear()
        }
        programar()
      }
    }),
    onlineManager.subscribe(empezarDeNuevo),
    focusManager.subscribe(empezarDeNuevo),
  ]

  return () => {
    bajas.forEach((soltar) => soltar())
    tanda += 1
    clearTimeout(reloj)
    ponerSenalDebil(false)
  }
}
