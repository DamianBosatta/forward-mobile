import { useEffect, useState } from 'react'
import NetInfo from '@react-native-community/netinfo'
import { onlineManager } from '@tanstack/react-query'
import { API_URL, fetchWithTimeout } from '@/core/api/client'

/** How long "Reintentar ahora" waits for the API before giving up (a short check, not a request that hangs). */
const PLAZO_REINTENTO_MS = 5_000
/** What `GET /health` of the API answers (pure liveness, anonymous): anything else is someone else talking. */
const RESPUESTA_DE_LA_API = 'Healthy'

const alConfirmarRed = new Set<() => void>()

/**
 * "Reintentar ahora" (MR-07): NetInfo can say "no internet" while the API is reachable (a warehouse wifi that blocks
 * NetInfo's test site), and then the actions waiting for signal stay paused with no way to force them. This asks our
 * own API (`/health`) right now: if it answers, the app is back online (React Query resumes the paused actions) and
 * the notice goes away; if not, nothing changes. A later NetInfo event still rules: if it says "no internet" again,
 * the app pauses again. Returns whether the API answered.
 *
 * Why not `NetInfo.configure({ reachabilityUrl: <API>/health })`, as the audit first proposed: NetInfo only uses
 * `reachabilityUrl` where the platform has no native reachability or with `useNativeReachability: false` (NetInfo
 * README, configuration table). Android and iOS have it and it is on by default, so the URL would be ignored; turning
 * native reachability off would make NetInfo poll our API in the background for every user. The button asks on demand.
 */
export async function reintentarConexionAhora(): Promise<boolean> {
  try {
    const respuesta = await fetchWithTimeout(`${API_URL}/health`, { method: 'GET' }, PLAZO_REINTENTO_MS)
    if (respuesta.status !== 200 || (await respuesta.text()).trim() !== RESPUESTA_DE_LA_API) return false
  } catch {
    return false
  }
  onlineManager.setOnline(true)
  alConfirmarRed.forEach((oyente) => oyente())
  return true
}

/**
 * Hook Senior para gestión de red.
 * Sincroniza el estado de red de React Native con el OnlineManager de TanStack Query.
 *
 * Alcanzabilidad desconocida (`isInternetReachable === null`, lo normal recién arrancada la app) no es "sin red":
 * solo un `false` afirmado lo es (RED-03), en los dos modos.
 * `desconocidoCuentaComoSinRed` ya no cambia cómo se lee `null` (el nombre quedó de antes); solo decide quién maneja
 * el OnlineManager: el modo por defecto (el aviso global, app/_layout) lo actualiza; con `false` no lo toca.
 */
export function useNetworkStatus({ desconocidoCuentaComoSinRed = true }: { desconocidoCuentaComoSinRed?: boolean } = {}) {
  const [isConnected, setIsConnected] = useState<boolean | null>(true)

  useEffect(() => {
    const confirmar = () => setIsConnected(true)
    alConfirmarRed.add(confirmar)
    return () => { alConfirmarRed.delete(confirmar) }
  }, [])

  useEffect(() => {
    // 1. Vincular NetInfo con React Query para que las queries reintenten auto al volver el wifi
    return NetInfo.addEventListener((state) => {
      const status = state.isConnected !== false && state.isInternetReachable !== false
      setIsConnected(status)
      if (desconocidoCuentaComoSinRed) onlineManager.setOnline(status)
    })
  }, [desconocidoCuentaComoSinRed])

  return { isConnected }
}
