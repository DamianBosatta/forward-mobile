import type { QueryClient } from '@tanstack/react-query'
import type { Persister } from '@tanstack/react-query-persist-client'
import { olvidarFiltros } from '@/core/hooks/useFiltroPersistente'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { marcarCierreManual } from '@/core/navigation/destinoPostLogin'
import { useAuthStore } from '../store/auth.store'
import { useOfertaDeHuella } from '../store/ofertaDeHuella.store'
import { forgetBiometricLogin } from '../utils/biometrics'

/**
 * The one logout of the app (audit A-01 + M-02). Every path ends here, in one of two kinds:
 * - manual: "Cerrar sesión" (Mi cuenta and the side menu, through `useCerrarSesion`) and changing server. It keeps the
 *   fingerprint credential and its decision, so the next login offers "Entrar con huella" (S2, SEG-R3-01, owner's
 *   decision: "cada uno tiene su teléfono").
 * - forced: the server rejects the refresh (`onUnauthorized`), or a path only drops the tokens. It also deletes the
 *   fingerprint credential and its decision (SEG-04): the session was not ended by the person.
 * Both empty the tokens, the react-query cache (memory and disk), the active trip, the saved list filters (a new
 * person does not inherit them) and any unanswered fingerprint offer. A different person logging in afterwards is
 * handled at login (`getBiometricChoiceFor`).
 *
 * What is NOT cleared on purpose: the per-user offline queues (`features/venta-sin-senal/lib/cola.ts`,
 * `features/logistica/cola/colaConsola.ts`) and the per-user stop idempotency keys (`consola-claves:{usuarioId}`,
 * `features/logistica/cola/clavesDeParada.ts`). They hold sales and deliveries not yet sent, and the keys those
 * retries must reuse; they are keyed by user, so another user of the phone neither sees nor sends them.
 */

export interface OpcionesDeCierre {
  /** The session expired or was rejected (not the person's choice): the fingerprint credential is deleted too. */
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
async function borrarDatosDeLaSesion({ forzado }: OpcionesDeCierre): Promise<void> {
  if (cacheDeLaApp) {
    cacheDeLaApp.queryClient.clear()
    await cacheDeLaApp.persister.removeClient()
  }
  useLogisticaStore.getState().reset()
  await useLogisticaStore.persist.clearStorage()
  await useHojaRutaGuardada.persist.clearStorage()
  olvidarFiltros()
  useOfertaDeHuella.getState().descartar()
  if (forzado) await forgetBiometricLogin()
}

/**
 * Closes the session on this phone: drops the tokens and empties the react-query cache (memory and disk), the
 * active trip (`forward-logistica-store`); a forced logout also deletes the fingerprint credential and its decision.
 * Callable outside React. Revoking on
 * the server and navigating are the caller's job (`useCerrarSesion`).
 */
export async function cerrarSesion(opciones: OpcionesDeCierre = {}): Promise<void> {
  // A logout the person chose: the screen they were on is not the destination of whoever logs in next (MA-07).
  if (!opciones.forzado) marcarCierreManual()
  cerrando = true
  try {
    useAuthStore.getState().logout()
  } finally {
    cerrando = false
  }
  await borrarDatosDeLaSesion(opciones)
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
    void borrarDatosDeLaSesion({ forzado: true })
  })
  return () => {
    dejarDeEscuchar()
    cacheDeLaApp = null
  }
}
