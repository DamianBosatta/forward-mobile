import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useNetworkStatus } from '@/core/utils/useNetworkStatus'
import { safeHaptics } from '@/core/utils/haptics'
import { esperaDeReintento } from '@/features/venta-sin-senal/hooks/useVentasSinSenal'
import { leerCola, parsearCola, resuelveParada, suscribirCola, textoDeCola, type AccionEnCola } from './colaConsola'
import { enviarPendientesConsola } from './enviarConsola'
import { invalidarPorCambioDeHojaDeRuta } from '@/libs/api-client/invalidaciones'

/** Solo lectura: lo que el chofer logueado dejó en el teléfono (sin enviar nada: eso lo hace `useEnvioConsolaSinSenal`). */
export function useColaConsola(): { items: AccionEnCola[]; esperando: AccionEnCola[]; paraRevisar: AccionEnCola[] } {
  const usuarioId = useAuthStore((s) => s.user?.id)
  const texto = useSyncExternalStore(suscribirCola, () => textoDeCola(usuarioId))
  return useMemo(() => {
    const items = parsearCola(texto)
    return {
      items,
      esperando: items.filter((a) => a.estado.tipo === 'esperando'),
      paraRevisar: items.filter((a) => a.estado.tipo === 'revisar'),
    }
  }, [texto])
}

/**
 * El envío: cuando hay señal (`useNetworkStatus`, NetInfo) manda lo que espera, en orden; si se corta, reintenta más
 * tarde, cada vez esperando más, y nunca mientras no hay señal. Se monta una vez en la app (`EnvioConsolaSinSenal`).
 */
export function useEnvioConsolaSinSenal() {
  const usuarioId = useAuthStore((s) => s.user?.id)
  const qc = useQueryClient()
  const { isConnected } = useNetworkStatus({ desconocidoCuentaComoSinRed: false })
  const { esperando } = useColaConsola()

  const conSenal = useRef(isConnected)
  conSenal.current = isConnected
  const fallos = useRef(0)
  const reintento = useRef<ReturnType<typeof setTimeout> | null>(null)
  // El usuario de ahora: una ronda que termina cuando ya cambió no programa nada (el reintento es de su cola).
  const usuarioActual = useRef(usuarioId)
  usuarioActual.current = usuarioId

  const enviar = useCallback(async () => {
    if (!usuarioId || conSenal.current === false) return
    if (reintento.current) clearTimeout(reintento.current)
    reintento.current = null
    const r = await enviarPendientesConsola(usuarioId, {
      alEnviar: (hojaDeRutaId) => { void invalidarPorCambioDeHojaDeRuta(qc, hojaDeRutaId) },
      alFallar: () => safeHaptics.notification('warning'),
    })
    if (usuarioActual.current !== usuarioId) return
    if (r !== 'sinSenal') {
      fallos.current = 0
      return
    }
    fallos.current += 1
    // Two calls can share one round (an action queued while it runs): only one retry stays scheduled.
    if (reintento.current) clearTimeout(reintento.current)
    reintento.current = setTimeout(() => { void enviar() }, esperaDeReintento(fallos.current))
  }, [usuarioId, qc])

  const hayEsperando = esperando.length > 0
  // Something new queued while a "Volver más tarde" or an arrival was waiting for its retry goes out at once too. Behind
  // a delivery it does not: the server already failed on it (or there is no way out) and its retry sends everything.
  const hayQueResolver = esperando.some(resuelveParada)
  const ultima = hayQueResolver ? undefined : esperando[esperando.length - 1]?.clave
  const anterior = useRef<{ usuarioId?: string; hayQueResolver: boolean }>({ hayQueResolver: false })
  useEffect(() => {
    // The last report left and only visit actions already tried wait: nothing new to send. The round that sent it schedules their retry;
    // sending now would spend one more of their attempts (`TOPE_DE_INTENTOS`) for each delivery.
    const soloSalioElReporte = anterior.current.usuarioId === usuarioId && anterior.current.hayQueResolver && !hayQueResolver
      && leerCola(usuarioId ?? '').every((a) => a.estado.tipo !== 'esperando' || a.estado.intentos > 0)
    anterior.current = { usuarioId, hayQueResolver }
    if (isConnected === false || !hayEsperando || soloSalioElReporte) return
    // Volvió la señal (o llegó una acción nueva): se manda ya, sin esperar el reintento.
    fallos.current = 0
    void enviar()
  }, [usuarioId, isConnected, hayEsperando, hayQueResolver, ultima, enviar])

  // Cambiar de usuario o cerrar sesión (y desmontar) corta el reintento y la cuenta de fallos: son de la cola de quien se fue.
  useEffect(() => () => {
    if (reintento.current) clearTimeout(reintento.current)
    reintento.current = null
    fallos.current = 0
  }, [usuarioId])

  return { enviarAhora: enviar }
}
