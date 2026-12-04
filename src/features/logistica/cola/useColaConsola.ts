import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useNetworkStatus } from '@/core/utils/useNetworkStatus'
import { safeHaptics } from '@/core/utils/haptics'
import { esperaDeReintento } from '@/features/venta-sin-senal/hooks/useVentasSinSenal'
import { accionesIlegibles, parsearCola, respaldarIlegibles, suscribirCola, textoDeCola, type AccionEnCola } from './colaConsola'
import { enviarPendientesConsola } from './enviarConsola'
import { invalidarPorCambioDeHojaDeRuta } from '@/libs/api-client/invalidaciones'

/**
 * Solo lectura: lo que el chofer logueado dejó en el teléfono (sin enviar nada: eso lo hace `useEnvioConsolaSinSenal`).
 * `ilegibles`: las acciones guardadas que no se pudieron leer y quedaron respaldadas aparte (MR-04).
 */
export function useColaConsola(): { items: AccionEnCola[]; esperando: AccionEnCola[]; paraRevisar: AccionEnCola[]; ilegibles: number } {
  const usuarioId = useAuthStore((s) => s.user?.id)
  const texto = useSyncExternalStore(suscribirCola, () => textoDeCola(usuarioId))
  const ilegibles = useSyncExternalStore(suscribirCola, () => accionesIlegibles(usuarioId))
  // Lo ilegible se respalda al abrir, no recién en la próxima escritura: así el aviso lo cuenta desde el principio.
  useEffect(() => { if (usuarioId) respaldarIlegibles(usuarioId) }, [usuarioId])
  return useMemo(() => {
    const items = parsearCola(texto)
    return {
      items,
      esperando: items.filter((a) => a.estado.tipo === 'esperando'),
      paraRevisar: items.filter((a) => a.estado.tipo === 'revisar'),
      ilegibles,
    }
  }, [texto, ilegibles])
}

/** El aviso de las acciones respaldadas por ilegibles: "N acciones que no se pudieron leer" (MR-04). */
export const textoAccionesIlegibles = (n: number) =>
  n === 1 ? '1 acción que no se pudo leer' : `${n} acciones que no se pudieron leer`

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
    reintento.current = setTimeout(() => { void enviar() }, esperaDeReintento(fallos.current))
  }, [usuarioId, qc])

  const hayEsperando = esperando.length > 0
  useEffect(() => {
    if (isConnected === false || !hayEsperando) return
    // Volvió la señal (o llegó una acción nueva): se manda ya, sin esperar el reintento.
    fallos.current = 0
    void enviar()
  }, [isConnected, hayEsperando, enviar])

  // Cambiar de usuario o cerrar sesión (y desmontar) corta el reintento y la cuenta de fallos: son de la cola de quien se fue.
  useEffect(() => () => {
    if (reintento.current) clearTimeout(reintento.current)
    reintento.current = null
    fallos.current = 0
  }, [usuarioId])

  return { enviarAhora: enviar }
}
