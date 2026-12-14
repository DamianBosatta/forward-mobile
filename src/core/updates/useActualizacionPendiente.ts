import { useCallback, useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { create } from 'zustand'

/** Lo mínimo que se usa de expo-updates (módulo nativo opcional). */
type ModuloUpdates = Pick<typeof import('expo-updates'), 'isEnabled' | 'checkForUpdateAsync' | 'fetchUpdateAsync' | 'reloadAsync'>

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

/** Whether a downloaded update is waiting: shared by the top banner, the Avisos inbox and the bell badge. */
export const useActualizacionLista = create<{ pendiente: boolean }>(() => ({ pendiente: false }))

/** Reloads the app with the downloaded update; does nothing without expo-updates. */
export function aplicarActualizacion(): void {
  cargarUpdates()?.reloadAsync().catch(() => {})
}

/**
 * Busca en silencio una actualización (OTA) al abrir la app y al volver a primer plano (máximo una vez cada 15 min) y la
 * descarga. Cuando hay una lista para aplicar, `pendiente` pasa a true; `actualizar` recarga la app con ella.
 * Sin expo-updates (dev client, Expo Go) o con las actualizaciones apagadas no hace nada y nunca falla.
 */
export function useActualizacionPendiente(): { pendiente: boolean; actualizar: () => void } {
  const pendiente = useActualizacionLista((s) => s.pendiente)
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
      const bajada = await updates.fetchUpdateAsync()
      if (bajada.isNew) useActualizacionLista.setState({ pendiente: true })
    } catch {
      // Sin señal o sin servidor: se vuelve a intentar al próximo primer plano.
    } finally {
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

  return { pendiente, actualizar: aplicarActualizacion }
}
