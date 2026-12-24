import { storage } from '@/core/utils/storage'

const CLAVE = 'aviso-llegada'

/** What the arrival notice remembers of one trip. On disk: Android may start only the JS for each reading. */
export interface MemoriaDeAvisos {
  hojaId: string
  /** Visits already asked in this approach (`seguirCercania`). */
  preguntadas: string[]
  /** The notice on the phone right now. */
  avisada: { aviso: string; visita: string } | null
  /** The last notice the driver answered: the same tap can arrive twice when it opens the app. */
  atendida: string | null
}

const vacia = (hojaId: string): MemoriaDeAvisos => ({ hojaId, preguntadas: [], avisada: null, atendida: null })

function leer(): MemoriaDeAvisos | null {
  try {
    const m = JSON.parse(storage.getString(CLAVE) ?? 'null') as Partial<MemoriaDeAvisos> | null
    return m?.hojaId && Array.isArray(m.preguntadas) ? { ...vacia(m.hojaId), ...m } : null
  } catch {
    return null
  }
}

export const avisoEnElTelefono = (): MemoriaDeAvisos['avisada'] => leer()?.avisada ?? null

export function memoriaDe(hojaId: string): MemoriaDeAvisos {
  const m = leer()
  return m?.hojaId === hojaId ? m : vacia(hojaId)
}

/** Changes the memory of a trip; the one of another trip is dropped. */
export function recordar(hojaId: string, cambio: Partial<Omit<MemoriaDeAvisos, 'hojaId'>>): void {
  storage.set(CLAVE, JSON.stringify({ ...memoriaDe(hojaId), ...cambio }))
}

export function olvidarAvisoEnElTelefono(): void {
  const m = leer()
  if (m?.avisada) storage.set(CLAVE, JSON.stringify({ ...m, avisada: null }))
}

/** The driver said "Deshacer" or "Volver más tarde" at the door: this visit is not asked until he leaves and comes back. */
export function noPreguntarEnEsteAcercamiento(hojaId: string, visita: string): void {
  const { preguntadas } = memoriaDe(hojaId)
  if (!preguntadas.includes(visita)) recordar(hojaId, { preguntadas: [...preguntadas, visita] })
}
