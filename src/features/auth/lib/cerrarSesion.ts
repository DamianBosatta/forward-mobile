import type { QueryClient } from '@tanstack/react-query'
import type { Persister } from '@tanstack/react-query-persist-client'
import { olvidarFiltros } from '@/core/hooks/useFiltroPersistente'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { estadoDelAlmacen } from '@/core/utils/storage'
import { useAuthStore } from '../store/auth.store'
import { useOfertaDeHuella } from '../store/ofertaDeHuella.store'
import { forgetBiometricLogin, forgetPermission } from '../utils/biometrics'

/**
 * The one logout of the app (audit A-01 + M-02). Every path ends here, in one of two kinds:
 * - manual: "Cerrar sesión" (Mi cuenta and the side menu, through `useCerrarSesion`) and changing server. It keeps the
 *   fingerprint permission and its decision, so the next login offers "Entrar con huella" (S2, SEG-R3-01, owner's
 *   decision: "cada uno tiene su teléfono").
 * - forced: the server rejects the refresh (`onUnauthorized`), or a path only drops the tokens. It also deletes the
 *   fingerprint permission that session was opened with (SEG-04): the server may have revoked it. What the person chose
 *   stays, and so does any other permission: one activated after a password login, or after turning the first one off.
 * Both empty the tokens, the react-query cache (memory and disk), the active trip, the saved list filters (a new
 * person does not inherit them) and any unanswered fingerprint offer. A different person logging in afterwards is
 * handled at login (`getBiometricChoiceFor`).
 *
 * What is NOT cleared on purpose: the per-user offline queues (`features/venta-sin-senal/lib/cola.ts`,
 * `features/logistica/cola/colaConsola.ts`) and the per-user stop idempotency keys (`consola-claves:{usuarioId}`,
 * `features/logistica/cola/clavesDeParada.ts`). They hold sales and deliveries not yet sent, and the keys those
 * retries must reuse; they are keyed by user, so another user of the phone neither sees nor sends them. The same goes for
 * the ids of fingerprint permissions still to be revoked (`permisoDeHuella.ts`).
 */

export interface OpcionesDeCierre {
  /** The session expired or was rejected (not the person's choice): the permission that opened it is deleted too. */
  forzado?: boolean
}

interface CacheDeLaApp {
  queryClient: QueryClient
  persister: Pick<Persister, 'removeClient'>
}

let cacheDeLaApp: CacheDeLaApp | null = null
/** True while `cerrarSesion()` drops the tokens: its own transition must not start a second cleanup. */
let cerrando = false

/**
 * Everything of the session except the tokens. `removeClient` goes AFTER `clear()`: each `removed` event that
 * `clear()` emits triggers a save, which MMKV (synchronous) writes at once; removing first would leave on disk
 * what that last event saves. Today that last save already has no queries (QueryCache removes, then notifies)
 * and no mutations (none is saved, `debePersistirMutacion`); `removeClient` still leaves the disk empty and
 * covers that changing: `MutationCache.clear()` notifies `removed` before emptying. It relies on a persister that
 * writes at once, like MMKV.
 */
async function borrarDatosDeLaSesion({ forzado, permisoDeOrigen }: OpcionesDeCierre & { permisoDeOrigen: string | null }): Promise<void> {
  if (cacheDeLaApp) {
    cacheDeLaApp.queryClient.clear()
    await cacheDeLaApp.persister.removeClient()
  }
  useLogisticaStore.getState().reset()
  await useLogisticaStore.persist.clearStorage()
  await useHojaRutaGuardada.persist.clearStorage()
  olvidarFiltros()
  useOfertaDeHuella.getState().descartar()
  if (!forzado) return
  // With the encrypted store unreadable nobody knows what opened the session: the whole fingerprint goes.
  if (estadoDelAlmacen().bloqueado) await forgetBiometricLogin()
  else if (permisoDeOrigen) await forgetPermission(permisoDeOrigen)
}

/**
 * Closes the session on this phone: drops the tokens and empties the react-query cache (memory and disk), the
 * active trip (`forward-logistica-store`); a forced logout also deletes the fingerprint permission that opened it.
 * Callable outside React. Revoking on
 * the server and navigating are the caller's job (`useCerrarSesion`).
 */
export async function cerrarSesion(opciones: OpcionesDeCierre = {}): Promise<void> {
  // Read before dropping the tokens: it goes with them.
  const { permisoDeOrigen } = useAuthStore.getState()
  cerrando = true
  try {
    useAuthStore.getState().logout()
  } finally {
    cerrando = false
  }
  await borrarDatosDeLaSesion({ ...opciones, permisoDeOrigen })
}

/**
 * Connects the app's query client and persister (`app/_layout.tsx`). It also listens to the auth store: a path
 * that only drops the tokens (`useAuthStore.getState().logout()`) still empties the rest, as a forced logout. It is a
 * safety net: the known forced paths (`onUnauthorized`, `hooks/useAuthGuard.ts`) call `cerrarSesion({ forzado: true })`. Rehydrating the session on app start or authenticating again clears nothing. Returns how to disconnect.
 */
export function conectarCierreDeSesion(queryClient: QueryClient, persister: Pick<Persister, 'removeClient'>): () => void {
  cacheDeLaApp = { queryClient, persister }
  const dejarDeEscuchar = useAuthStore.subscribe((estado, antes) => {
    if (cerrando || !antes.isAuthenticated || estado.isAuthenticated) return
    void borrarDatosDeLaSesion({ forzado: true, permisoDeOrigen: antes.permisoDeOrigen })
  })
  return () => {
    dejarDeEscuchar()
    cacheDeLaApp = null
  }
}
