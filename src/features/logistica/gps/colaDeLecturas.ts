import { storage } from '@/core/utils/storage'
import type { PosicionViaje } from '@/libs/api-client/types'

export type LecturaEnCola<Campo extends string> = PosicionViaje & Record<Campo, string>

/**
 * Lecturas del GPS que todavía no salieron: cada una entra con su hora original y el id de lo que registra (`campo`:
 * el viaje o la jornada). Una lista por usuario en el MMKV cifrado: cerrar sesión no la borra y otro usuario del
 * teléfono no la ve ni la manda.
 */
export function crearColaDeLecturas<Campo extends string>(prefijo: string, campo: Campo) {
  type Lectura = LecturaEnCola<Campo>
  const claveDeCola = (usuarioId: string) => `${prefijo}:${usuarioId}`
  const oyentes = new Set<() => void>()
  const idDe = (l: Lectura): string => l[campo]
  const orden = (a: Lectura, b: Lectura) => a.registradaEn.localeCompare(b.registradaEn)
  const claveDe = (l: Lectura) => `${idDe(l)}|${l.registradaEn}`

  const esLectura = (v: unknown): v is Lectura => {
    const l = v as Partial<Lectura> | null
    return typeof l === 'object' && l !== null && typeof l[campo] === 'string' && typeof l.registradaEn === 'string'
      && typeof l.latitud === 'number' && typeof l.longitud === 'number'
  }

  /** El texto guardado tal cual (para `useSyncExternalStore`: cambia solo si cambió la cola). */
  const texto = (usuarioId: string | undefined): string | undefined =>
    usuarioId ? storage.getString(claveDeCola(usuarioId)) : undefined

  /** Las lecturas del usuario, las más viejas primero. */
  function leer(usuarioId: string): Lectura[] {
    try {
      const lista: unknown = JSON.parse(texto(usuarioId) ?? '[]')
      return Array.isArray(lista) ? lista.filter(esLectura).sort(orden) : []
    } catch {
      return []
    }
  }

  function escribir(usuarioId: string, lista: Lectura[]): void {
    storage.set(claveDeCola(usuarioId), JSON.stringify(lista))
    oyentes.forEach((o) => o())
  }

  const sinRepetir = (lista: Lectura[]): Lectura[] => {
    const porClave = new Map<string, Lectura>()
    for (const l of lista) if (!porClave.has(claveDe(l))) porClave.set(claveDe(l), l)
    return [...porClave.values()].sort(orden)
  }

  return {
    texto,
    leer,
    suscribir(oyente: () => void): () => void {
      oyentes.add(oyente)
      return () => { oyentes.delete(oyente) }
    },
    /** La misma hora del mismo id queda una sola vez: es la clave con la que el servidor deduplica. */
    encolar(usuarioId: string, nuevas: Lectura[]): void {
      if (nuevas.length > 0) escribir(usuarioId, sinRepetir([...leer(usuarioId), ...nuevas]))
    },
    /** Saca las que ya se resolvieron (las de una lectura nueva, llegada mientras tanto, se quedan). */
    quitar(usuarioId: string, resueltas: Lectura[]): void {
      const claves = new Set(resueltas.map(claveDe))
      escribir(usuarioId, leer(usuarioId).filter((l) => !claves.has(claveDe(l))))
    },
    descartar(usuarioId: string, id: string): void {
      escribir(usuarioId, leer(usuarioId).filter((l) => idDe(l) !== id))
    },
    /** Pasa todas las lecturas de un id a otro (el servidor ya tenía uno abierto y manda el suyo). */
    pasarA(usuarioId: string, de: string, a: string): void {
      escribir(usuarioId, sinRepetir(leer(usuarioId).map((l) => (idDe(l) === de ? { ...l, [campo]: a } : l))))
    },
  }
}
