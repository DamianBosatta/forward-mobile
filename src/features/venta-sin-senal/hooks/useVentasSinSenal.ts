import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { invalidarPorCambioDeVenta } from '@/libs/api-client/invalidaciones'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useNetworkStatus } from '@/core/utils/useNetworkStatus'
import { api } from '@/core/api/client'
import { useDescartarBorradorVenta, type BorradorVenta } from '@/libs/api-client/ventas'
import { descartarSiNoCambio } from '@/features/venta-nueva/lib/descartarSiNoCambio'
import { borradorEnUso } from '@/features/venta-nueva/lib/ventaEnCurso'
import { borradorPendiente, colaReservaBorrador, leerCola, limpiarBorradoresResueltos, limpiarEnviadasViejas, olvidarBorrador, parsearCola, suscribirCola, textoDeCola, type VentaEnCola } from '../lib/cola'
import { enviarPendientes, type ResultadoRonda } from '../lib/enviar'

const PRIMERA_ESPERA_MS = 15_000
const ESPERA_MAXIMA_MS = 10 * 60_000

/** Cuánto esperar antes del reintento número `intento` (1, 2, …): se duplica, hasta 10 minutos. */
export function esperaDeReintento(intento: number): number {
  return Math.min(PRIMERA_ESPERA_MS * 2 ** Math.max(0, intento - 1), ESPERA_MAXIMA_MS)
}

/** Después de una ronda, automática o a mano: lo que se mandó creó ventas (o borradores) en el servidor, y Ventas, Inicio y stock lo muestran ya. */
export function refrescarTrasEnviar(queryClient: QueryClient, resultado: ResultadoRonda) {
  if (resultado !== 'vacia' && resultado !== 'sinSenal') void invalidarPorCambioDeVenta(queryClient)
}

/** Solo lectura: las ventas guardadas en el teléfono del usuario logueado (sin enviar nada: eso lo hace useVentasSinSenal). */
export function useColaDelUsuario(): VentaEnCola[] {
  const usuarioId = useAuthStore((s) => s.user?.id)
  const texto = useSyncExternalStore(suscribirCola, () => textoDeCola(usuarioId))
  return useMemo(() => parsearCola(texto), [texto])
}

/**
 * Las ventas guardadas en el teléfono del usuario logueado (V9), y su envío: cuando hay señal
 * (`useNetworkStatus`, NetInfo) manda lo que espera; si se corta, reintenta más tarde, cada vez
 * esperando más, y nunca mientras no hay señal. Las enviadas de otro día se limpian al abrir.
 */
export function useVentasSinSenal() {
  const usuarioId = useAuthStore((s) => s.user?.id)
  const queryClient = useQueryClient()
  const { isConnected } = useNetworkStatus({ desconocidoCuentaComoSinRed: false })
  const items = useColaDelUsuario()
  const grupos = useMemo(() => agrupar(items), [items])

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
    const r = await enviarPendientes(usuarioId)
    if (usuarioActual.current !== usuarioId) return
    refrescarTrasEnviar(queryClient, r)
    if (r !== 'sinSenal') {
      fallos.current = 0
      return
    }
    fallos.current += 1
    reintento.current = setTimeout(() => { void enviar() }, esperaDeReintento(fallos.current))
  }, [usuarioId, queryClient])

  useEffect(() => {
    if (usuarioId) limpiarEnviadasViejas(usuarioId)
  }, [usuarioId])

  const hayEsperando = grupos.esperando.length > 0
  useEffect(() => {
    if (isConnected === false || !hayEsperando) return
    // Volvió la señal (o llegó una venta nueva): se manda ya, sin esperar el reintento.
    fallos.current = 0
    void enviar()
  }, [isConnected, hayEsperando, enviar])

  // Cambiar de usuario o cerrar sesión (y desmontar) corta el reintento y la cuenta de fallos: son de la cola de quien se fue.
  useEffect(() => () => {
    if (reintento.current) clearTimeout(reintento.current)
    reintento.current = null
    fallos.current = 0
  }, [usuarioId])

  // La venta ya se grabó: el borrador del que salió se borra. Nunca antes (esperando o para revisar, es lo que el vendedor
  // puede retomar) ni si lo está usando la venta en curso. Se relee antes: si cambió desde que se encoló, o no se sabe cómo
  // estaba, queda en Borradores. Si no se pudo, se prueba con el próximo cambio o la próxima señal.
  const { mutateAsync: descartarBorrador } = useDescartarBorradorVenta()
  const descartando = useRef(new Set<string>())
  useEffect(() => {
    if (!usuarioId || isConnected === false) return
    for (const v of items) {
      const id = borradorPendiente(v)
      if (!id || descartando.current.has(v.clave) || borradorEnUso(id) || colaReservaBorrador(items, id)) continue
      descartando.current.add(v.clave)
      const libre = () => usuarioActual.current === usuarioId && !borradorEnUso(id) && !colaReservaBorrador(leerCola(usuarioId), id)
      void descartarSiNoCambio(id, { descartar: descartarBorrador, conocido: v.borradorConocido, libre }).then((resuelto) => {
        descartando.current.delete(v.clave)
        if (!resuelto || usuarioActual.current !== usuarioId) return
        olvidarBorrador(usuarioId, v.clave)
        limpiarEnviadasViejas(usuarioId)
      })
    }
  }, [usuarioId, isConnected, items, descartarBorrador])

  // Las que quedaron en Borradores se sacan de la cola cuando el vendedor ya las resolvió (confirmó o descartó).
  const enBorradores = items.flatMap((v) => (v.estado.tipo === 'enBorradores' ? [v.estado.ventaId] : [])).join(',')
  useEffect(() => {
    if (!usuarioId || !enBorradores || isConnected === false) return
    let vigente = true
    api.get<BorradorVenta[]>('/api/v1/Ventas/borradores/mios')
      .then((mios) => { if (vigente && Array.isArray(mios)) limpiarBorradoresResueltos(usuarioId, mios.map((b) => b.id)) })
      .catch(() => undefined) // sin lista no se saca nada: se vuelve a probar con la próxima señal
    return () => { vigente = false }
  }, [usuarioId, enBorradores, isConnected])

  return { items, ...grupos, sinSenal: isConnected === false, enviarAhora: enviar }
}

/** Esperando (en el teléfono), para revisar (el servidor la rechazó o quedó en Borradores) y enviadas. */
export function agrupar(items: VentaEnCola[]) {
  return {
    esperando: items.filter((v) => v.estado.tipo === 'esperando'),
    paraRevisar: items.filter((v) => v.estado.tipo === 'revisar' || v.estado.tipo === 'enBorradores'),
    enviadas: items.filter((v) => v.estado.tipo === 'enviada'),
  }
}
