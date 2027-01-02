import type { QueryClient } from '@tanstack/react-query'
import type { Persister } from '@tanstack/react-query-persist-client'
import type { RechazoDelRefresh } from '@/core/api/client'
import { olvidarFiltros } from '@/core/hooks/useFiltroPersistente'
import { estadoDelAlmacen } from '@/core/utils/storage'
import { useAuthStore } from '../store/auth.store'
import { useOfertaDeHuella } from '../store/ofertaDeHuella.store'
import { forgetBiometricLogin, forgetPermission } from '../utils/biometrics'
import { limpiezasDeSesion } from './limpiezasDeSesion'
import { darPorTerminadaLaSesion } from './numeroDeSesion'

/**
 * The one logout of the app (audit A-01 + M-02). Every path ends here, in one of two kinds:
 * - manual: "Cerrar sesión" (Mi cuenta and the side menu, through `useCerrarSesion`) and changing server. It keeps the
 *   fingerprint permission and its decision, so the next login offers "Entrar con huella" (S2, SEG-R3-01, owner's
 *   decision: "cada uno tiene su teléfono").
 * - forced: the server answered `invalid_grant` to the refresh, or the locked storage was reset. It also deletes the
 *   fingerprint permission that session was opened with (SEG-04): the server may have revoked it. What the person chose
 *   stays, and so does any other permission: one activated after a password login, or after turning the first one off.
 * A refresh rejected with anything else closes the session too, but as a manual logout: it says nothing about the
 * permission, and if it was revoked the next "Entrar con huella" finds out.
 * Both empty the tokens, the react-query cache (memory and disk), the active trip, the saved list filters (a new
 * person does not inherit them) and any unanswered fingerprint offer. A different person logging in afterwards is
 * handled at login (`getBiometricChoiceFor`).
 *
 * What is NOT cleared on purpose: the per-user offline queues (`features/venta-sin-senal/lib/cola.ts`,
 * `features/logistica/cola/colaConsola.ts`) and the per-user stop idempotency keys (`consola-claves:{usuarioId}`,
 * `features/logistica/cola/clavesDeParada.ts`), nor the money ones (`idempotencia:{usuarioId}:*`,
 * `core/utils/idempotencia.ts`; the sale's is in `features/venta-nueva/lib/claveDeVenta.ts`). They hold sales and
 * deliveries not yet sent, and the keys those retries must reuse; they are keyed by user, so another user of the phone neither sees nor sends them. The same goes for
 * the ids of fingerprint permissions still to be revoked (`permisoDeHuella.ts`).
 */

export interface OpcionesDeCierre {
  /** The server said `invalid_grant`, or the locked storage was reset: the permission that opened the session goes too. */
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
  darPorTerminadaLaSesion()
  await correrTodos([
    // Two steps: a `clear()` that throws must not leave the saved cache on disk.
    () => cacheDeLaApp?.queryClient.clear(),
    async () => { await cacheDeLaApp?.persister.removeClient() },
    // What the features registered: today, the active trip (`features/logistica/store/logistica.store.ts`).
    ...limpiezasDeSesion(),
    olvidarFiltros,
    () => useOfertaDeHuella.getState().descartar(),
    async () => {
      if (!forzado) return
      // With the encrypted store unreadable nobody knows what opened the session: the whole fingerprint goes.
      if (estadoDelAlmacen().bloqueado) await forgetBiometricLogin()
      else if (permisoDeOrigen) await forgetPermission(permisoDeOrigen)
    },
  ])
}

/**
 * One at a time and in order. A step that fails does not stop the next ones (they would leave the person's data on the
 * phone); the logout still rejects, with the first failure.
 */
async function correrTodos(pasos: readonly (() => void | Promise<void>)[]): Promise<void> {
  const fallos: unknown[] = []
  for (const paso of pasos) {
    try {
      await paso()
    } catch (error) {
      fallos.push(error)
    }
  }
  if (fallos.length) throw fallos[0]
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

/** The API client's `onUnauthorized`, the same after a sign-in (`useAuth`) and on app start (`hooks/useAuthGuard.ts`). */
export function alRechazarElRefresh({ invalidGrant }: RechazoDelRefresh): void {
  void cerrarSesion({ forzado: invalidGrant })
}

/**
 * Connects the app's query client and persister (`app/_layout.tsx`). It also listens to the auth store: a path
 * that only drops the tokens (`useAuthStore.getState().logout()`) still empties the rest, as a manual logout: the server
 * said nothing about the fingerprint. It is a safety net, every known path calls `cerrarSesion()`. Rehydrating the session on app start or authenticating again clears nothing. Returns how to disconnect.
 */
export function conectarCierreDeSesion(queryClient: QueryClient, persister: Pick<Persister, 'removeClient'>): () => void {
  cacheDeLaApp = { queryClient, persister }
  const dejarDeEscuchar = useAuthStore.subscribe((estado, antes) => {
    if (cerrando || !antes.isAuthenticated || estado.isAuthenticated) return
    void borrarDatosDeLaSesion({ permisoDeOrigen: null })
  })
  return () => {
    dejarDeEscuchar()
    cacheDeLaApp = null
  }
}
