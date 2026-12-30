import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { useNetworkStatus } from '@/core/utils/useNetworkStatus'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { esperaDeReintento } from '@/features/venta-sin-senal/hooks/useVentasSinSenal'
import { refrescarJornada, revisarRegistro } from '../lib/acciones'
import { colaPuntos } from '../lib/colaPuntos'
import { cambiarJornada, leerJornada, suscribirJornada, textoDeJornada } from '../lib/estadoJornada'
import { puedeTenerJornada } from '../lib/puedeTenerJornada'
import { cancelarRecordatorio, programarRecordatorio } from '../lib/recordatorio'
import { useUiJornada } from '../lib/uiJornada'
import { sincronizarJornada, type ResultadoSincronizar } from '../lib/sincronizar'

const CADA_CUANTO_REVISAR_MS = 60_000

/**
 * Mantiene la jornada al día con la app abierta: trae el estado del servidor al entrar, al volver a la app y al volver
 * la señal; manda lo que espera, reintentando con pausas; programa el recordatorio y corta a la hora del cierre automático.
 */
export function useEnvioJornada() {
  const usuarioId = useAuthStore((s) => (s.isAuthenticated ? s.user?.id : undefined))
  // Si los permisos cambian con la app abierta, se vuelve a leer.
  const puedeTener = useAuthStore((s) => puedeTenerJornada(s.user?.permissions))
  const { isConnected } = useNetworkStatus({ desconocidoCuentaComoSinRed: false })
  const texto = useSyncExternalStore(suscribirJornada, () => textoDeJornada(usuarioId))
  const puntos = useSyncExternalStore(colaPuntos.suscribir, () => colaPuntos.texto(usuarioId))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { jornada, pendientes, ajustes } = useMemo(() => leerJornada(usuarioId), [usuarioId, texto])
  const hayPendientes = pendientes.length > 0 || (!!puntos && puntos !== '[]')
  const ultimaOperacion = JSON.stringify(pendientes)

  const conSenal = useRef(isConnected)
  conSenal.current = isConnected
  const usuarioActual = useRef(usuarioId)
  usuarioActual.current = usuarioId
  const fallos = useRef(0)
  const reintento = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Si lo que falló fue leer el estado, el reintento también lo lee.
  const faltaLeer = useRef(false)

  const cortarReintento = useCallback(() => {
    if (reintento.current) clearTimeout(reintento.current)
    reintento.current = null
  }, [])

  const correr = useCallback(async (leer: boolean) => {
    if (!usuarioId || conSenal.current === false) return
    cortarReintento()
    faltaLeer.current ||= leer
    const r: ResultadoSincronizar = await (faltaLeer.current ? refrescarJornada(usuarioId) : sincronizarJornada(usuarioId))
    if (usuarioActual.current !== usuarioId) return
    cortarReintento()
    if (r === 'alDia') {
      fallos.current = 0
      faltaLeer.current = false
      return
    }
    fallos.current += 1
    reintento.current = setTimeout(() => { void correr(false) }, esperaDeReintento(fallos.current))
  }, [usuarioId, cortarReintento])

  // Al entrar y al volver la señal. Sin señal, el registro igual se revisa: la tarea no la necesita.
  useEffect(() => {
    if (!usuarioId) return
    void revisarRegistro(usuarioId)
    if (isConnected !== false) void correr(true).then(() => (usuarioActual.current === usuarioId ? revisarRegistro(usuarioId) : undefined))
    return () => {
      cortarReintento()
      fallos.current = 0
      faltaLeer.current = false
    }
  }, [usuarioId, puedeTener, isConnected, correr, cortarReintento])

  // Algo nuevo para mandar.
  useEffect(() => {
    if (hayPendientes) void correr(false)
  }, [hayPendientes, ultimaOperacion, correr])

  useEffect(() => {
    if (!usuarioId) return
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active') return
      useUiJornada.getState().avanzarHora()
      // Sin esperar al servidor: en segundo plano Android no deja rearmar la tarea y pudo quedar pendiente.
      void revisarRegistro(usuarioId)
      void correr(true).then(() => (usuarioActual.current === usuarioId ? revisarRegistro(usuarioId) : undefined))
    })
    return () => sub.remove()
  }, [usuarioId, correr])

  useEffect(() => {
    if (!usuarioId) return
    const t = setInterval(() => { if (AppState.currentState === 'active') useUiJornada.getState().avanzarHora() }, CADA_CUANTO_REVISAR_MS)
    return () => clearInterval(t)
  }, [usuarioId])

  const jornadaId = jornada?.id
  const cierreAutomaticoEl = jornada?.cierreAutomaticoEl
  const { horaRecordatorio } = ajustes

  useEffect(() => {
    const abierta = leerJornada(usuarioId).jornada
    if (abierta) void programarRecordatorio(abierta, horaRecordatorio)
    else void cancelarRecordatorio()
  }, [usuarioId, jornadaId, cierreAutomaticoEl, horaRecordatorio])

  // La hora del cierre automático con la app abierta: se guarda el cierre (las pantallas cambian solas) y se suelta el GPS.
  useEffect(() => {
    if (!usuarioId || !cierreAutomaticoEl) return
    const t = setTimeout(() => {
      cambiarJornada(usuarioId, (e) => e)
      void revisarRegistro(usuarioId)
    }, Math.max(0, Date.parse(cierreAutomaticoEl) - Date.now()))
    return () => clearTimeout(t)
  }, [usuarioId, cierreAutomaticoEl])

  // Mientras hay jornada: detecta el GPS apagado o el permiso sacado sin salir de la app.
  useEffect(() => {
    if (!usuarioId || !jornadaId) return
    const t = setInterval(() => { if (AppState.currentState === 'active') void revisarRegistro(usuarioId) }, CADA_CUANTO_REVISAR_MS)
    return () => clearInterval(t)
  }, [usuarioId, jornadaId])
}
