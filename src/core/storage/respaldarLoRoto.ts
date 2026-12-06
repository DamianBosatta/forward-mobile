import { storage } from '@/core/utils/storage'
import { logger } from '@/core/utils/logger'

/**
 * Before a queue stored under `clave` is overwritten, what cannot be read (broken text or invalid entries) is backed up
 * to `${clave}:rotas` and a warning is logged: the queue keeps working with what is valid and the rest stays there to be
 * reviewed instead of disappearing in silence. Earlier backups are kept. One copy for every offline queue (sales, console).
 */
export function respaldarLoRoto(clave: string, esValida: (v: unknown) => boolean, etiqueta: string): void {
  const texto = storage.getString(clave)
  if (texto === undefined) return
  let rotas: unknown[]
  try {
    const lista: unknown = JSON.parse(texto)
    rotas = Array.isArray(lista) ? lista.filter((v) => !esValida(v)) : [texto]
  } catch {
    rotas = [texto]
  }
  if (rotas.length === 0) return
  const claveDeRotas = `${clave}:rotas`
  let previas: unknown[] = []
  try {
    const p: unknown = JSON.parse(storage.getString(claveDeRotas) ?? '[]')
    if (Array.isArray(p)) previas = p
  } catch { /* the earlier backup was broken too: it is replaced */ }
  storage.set(claveDeRotas, JSON.stringify([...previas, ...rotas]))
  logger.warn(`${etiqueta}: se respaldaron entradas ilegibles`, { cantidad: rotas.length })
}
