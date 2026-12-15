import { useCallback, useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { create } from 'zustand'

/** Lo mínimo que se usa de expo-updates (módulo nativo opcional). */
type ModuloUpdates = Pick<typeof import('expo-updates'), 'isEnabled' | 'checkForUpdateAsync' | 'fetchUpdateAsync' | 'reloadAsync'>

/** Longest the panel blocks the app while a download makes no progress; then it is released and the next foreground retries. */
export const TOPE_DE_DESCARGA_MS = 90_000

/** Cada cuánto se vuelve a mirar al volver a primer plano: una vez por cuarto de hora como máximo. */
export const ESPERA_ENTRE_REVISIONES_MS = 15 * 60_000

/** Optional native module, as in perfil/lib/version.ts: absent in a dev client without expo-updates. */
function cargarUpdates(): ModuloUpdates | null {
  try {
    const m = require('expo-updates') as ModuloUpdates
    return m?.isEnabled ? m : null
  } catch {
    return null
  }
}

/**
 * Shared by the blocking panel, the Avisos inbox and the bell badge. `descargando`: a new version exists and is being
 * downloaded. `pendiente`: it is downloaded and waits for the reload.
 */
export const useActualizacionLista = create<{ pendiente: boolean; descargando: boolean }>(() => ({ pendiente: false, descargando: false }))

/**
 * Grace before the forced reload so the local drafts are on disk. They already save on every change: `useBorradorLocal`
 * after 400 ms without typing (src/core/borradores) and the purchase draft after 800 ms; the storage write is
 * synchronous. A reload kills the JS thread without unmounting, so a change typed in the last instant would be lost:
 * this waits for the longest of those timers to fire.
 */
export const ESPERA_ANTES_DE_REINICIAR_MS = 900

/** Reloads the app with the downloaded update; does nothing without expo-updates. `alFallar`: nothing to reload or it was refused. */
export function aplicarActualizacion(alFallar?: () => void): void {
  const updates = cargarUpdates()
  if (!updates) return alFallar?.()
  updates.reloadAsync().catch(() => alFallar?.())
}

/** The forced update: lets the pending draft writes finish, then reloads. */
function actualizarSinPerderBorradores(alFallar?: () => void): void {
  setTimeout(() => aplicarActualizacion(alFallar), ESPERA_ANTES_DE_REINICIAR_MS)
}

/**
 * Busca una actualización (OTA) al abrir la app y al volver a primer plano (máximo una vez cada 15 min) y la
 * descarga. Cuando hay una lista para aplicar, `pendiente` pasa a true; `actualizar` recarga la app con ella.
 * Sin expo-updates (dev client, Expo Go) o con las actualizaciones apagadas no hace nada y nunca falla.
 */
export function useActualizacionPendiente(): { pendiente: boolean; descargando: boolean; actualizar: (alFallar?: () => void) => void } {
  const pendiente = useActualizacionLista((s) => s.pendiente)
  const descargando = useActualizacionLista((s) => s.descargando)
  const ultima = useRef<number | null>(null)
  const enCurso = useRef(false)

  const revisar = useCallback(async () => {
    const updates = cargarUpdates()
    if (!updates || enCurso.current) return
    const ahora = Date.now()
    if (ultima.current !== null && ahora - ultima.current < ESPERA_ENTRE_REVISIONES_MS) return
    ultima.current = ahora
    enCurso.current = true
    try {
      const { isAvailable } = await updates.checkForUpdateAsync()
      if (!isAvailable) return
      useActualizacionLista.setState({ descargando: true })
      const bajada = updates.fetchUpdateAsync().then((r) => {
        // Also when it finishes after the timeout: the panel then comes back as ready.
        if (r.isNew) useActualizacionLista.setState({ pendiente: true })
      })
      // Weak signal: a hung download must not keep the app blocked. It keeps running; only the panel is released.
      let reloj: ReturnType<typeof setTimeout> | undefined
      const vencio = new Promise<'vencio'>((resolve) => { reloj = setTimeout(() => resolve('vencio'), TOPE_DE_DESCARGA_MS) })
      try {
        if ((await Promise.race([bajada, vencio])) === 'vencio') {
          bajada.catch(() => {})
          ultima.current = null
        }
      } finally {
        clearTimeout(reloj)
      }
    } catch {
      // Sin señal o sin servidor: se vuelve a intentar al próximo primer plano, sin esperar los 15 min.
      ultima.current = null
    } finally {
      useActualizacionLista.setState({ descargando: false })
      enCurso.current = false
    }
  }, [])

  useEffect(() => {
    void revisar()
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void revisar()
    })
    return () => sub.remove()
  }, [revisar])

  return { pendiente, descargando, actualizar: actualizarSinPerderBorradores }
}
