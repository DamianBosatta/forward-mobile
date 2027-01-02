import { useMemo, useSyncExternalStore } from 'react'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useColaConsola } from '@/features/logistica/cola/useColaConsola'
import { leerPosiciones, suscribirPosiciones, textoDePosiciones } from '@/features/logistica/gps/colaPosiciones'
import { colaPuntos } from '@/features/jornada/lib/colaPuntos'
import { leerJornada, suscribirJornada, textoDeJornada } from '@/features/jornada/lib/estadoJornada'
import { useColaDelUsuario } from '@/features/venta-sin-senal/hooks/useVentasSinSenal'

/**
 * Solo lectura: lo que quien está logueado tiene en las colas del teléfono y todavía no llegó al servidor. Las lecturas de
 * ubicación van aparte de los envíos. No cuenta las ventas ya enviadas o en Borradores ni el "visto" de un cierre.
 */
export function useSinMandar() {
  const usuarioId = useAuthStore((s) => s.user?.id)
  const ventas = useColaDelUsuario()
  const reparto = useColaConsola().items
  const jornada = useSyncExternalStore(suscribirJornada, () => textoDeJornada(usuarioId))
  const posiciones = useSyncExternalStore(suscribirPosiciones, () => textoDePosiciones(usuarioId))
  const puntos = useSyncExternalStore(colaPuntos.suscribir, () => colaPuntos.texto(usuarioId))

  return useMemo(() => {
    const ventasSinMandar = ventas.filter((v) => v.estado.tipo === 'esperando' || v.estado.tipo === 'revisar')
    const deJornada = jornada && usuarioId ? leerJornada(usuarioId).pendientes.filter((o) => o.tipo !== 'visto').length : 0
    const ubicaciones = usuarioId && (posiciones || puntos) ? leerPosiciones(usuarioId).length + colaPuntos.leer(usuarioId).length : 0
    return {
      ventas: ventasSinMandar.length,
      reparto: reparto.length,
      jornada: deJornada,
      envios: ventasSinMandar.length + reparto.length + deJornada,
      ubicaciones,
      paraRevisar: [...ventasSinMandar, ...reparto].some((x) => x.estado.tipo === 'revisar'),
    }
  }, [usuarioId, ventas, reparto, jornada, posiciones, puntos])
}
