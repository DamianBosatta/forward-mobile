import * as FileSystem from 'expo-file-system/legacy'

/**
 * Remito photo taken without signal (MR-05, owner decision 2026-12-02). A delivery without payment needs the photo of
 * the signed remito; when it cannot be uploaded, it is copied here (documentDirectory: the OS does not clear it, unlike
 * the camera cache) and the delivery closes into the console queue with the file name. The queue uploads it when the
 * signal returns and deletes the file once the delivery is acknowledged (or the driver discards it).
 *
 * The queue keeps only the file NAME: the absolute path of the app container can change between installs/updates on iOS.
 */

const CARPETA = 'fotos-remito-pendientes/'

const carpeta = () => `${FileSystem.documentDirectory ?? ''}${CARPETA}`

/** Where a pending photo lives on this phone. */
export const uriDeFotoPendiente = (nombre: string): string => `${carpeta()}${nombre}`

/** Copies the photo the camera took to the pending folder and returns its name (the one the queue keeps). */
export async function guardarFotoPendiente(uri: string): Promise<string> {
  const extension = /\.(\w+)$/.exec(uri.split('?')[0])?.[1]?.toLowerCase() ?? 'jpg'
  const nombre = `remito-${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension}`
  await FileSystem.makeDirectoryAsync(carpeta(), { intermediates: true }).catch(() => undefined)
  await FileSystem.copyAsync({ from: uri, to: uriDeFotoPendiente(nombre) })
  return nombre
}

export async function existeFotoPendiente(nombre: string): Promise<boolean> {
  try {
    return (await FileSystem.getInfoAsync(uriDeFotoPendiente(nombre))).exists
  } catch {
    return false
  }
}

/** Deletes it from the phone. Idempotent: a missing file or a failure is not an error (nothing else depends on it). */
export async function borrarFotoPendiente(nombre: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(uriDeFotoPendiente(nombre), { idempotent: true })
  } catch {
    // Nothing to do: at worst a file is left in the app folder.
  }
}
