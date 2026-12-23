import { clienteConfigurado, configureApiClient, loadSavedApiUrl, type RechazoDelRefresh } from '@/core/api/client'
import { logger } from '@/core/utils/logger'
import { useAuthStore } from '../store/auth.store'

type Tokens = { accessToken: string; refreshToken: string }

/**
 * Stores the renewed pair: the server already retired the previous one. zustand calls its listeners before it writes to
 * disk, so one that throws would leave the retired pair saved; in that case it is written here.
 */
function guardarTokens(tokens: Tokens): void {
  try {
    useAuthStore.getState().setTokens(tokens)
  } catch (e) {
    logger.warn('Un oyente de la sesión falló al renovar el token', e)
    const { storage, name = '', partialize = (s) => s, version = 0 } = useAuthStore.persist.getOptions()
    void storage?.setItem(name, { state: partialize(useAuthStore.getState()) as never, version })
  }
}

const refreshGuardado = () => useAuthStore.getState().refreshToken

/**
 * The one place that connects the API client to the saved session: the sign-in (`useAuth`), the app start
 * (`useAuthGuard`) and the start without screens. They only differ in what a rejected renewal does.
 */
export function configurarClienteDeLaSesion(
  onUnauthorized: (rechazo: RechazoDelRefresh) => void, getRefreshToken: () => string | null = refreshGuardado,
): void {
  configureApiClient({
    getToken: () => useAuthStore.getState().accessToken,
    getRefreshToken,
    onTokensRefreshed: guardarTokens,
    onUnauthorized,
  })
}

/** The refresh token the server answered `invalid_grant` to without screens. In memory: a new process may try it once more. */
let rechazado: string | null = null

/**
 * Android can start only the JS to deliver a location: no screen mounts and nobody configures the client. A rejected
 * renewal closes nothing here (without the app's query client a logout would leave its cache on disk): the points stay
 * queued and the app closes the session when it opens and configures the client its own way. Only after `invalid_grant`
 * that refresh token is not sent again: any other 4xx may come from a proxy, so the next reading tries once more. If
 * someone already configured it, this does nothing.
 */
export async function prepararClienteSinPantallas(): Promise<void> {
  if (clienteConfigurado()) return
  // Only a dev build saves another server. A release has nothing to wait for.
  if (__DEV__) {
    await loadSavedApiUrl()
    if (clienteConfigurado()) return
  }
  configurarClienteDeLaSesion(
    ({ invalidGrant }) => { if (invalidGrant) rechazado = refreshGuardado() },
    () => (refreshGuardado() === rechazado ? null : refreshGuardado()),
  )
}
