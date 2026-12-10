import { useEffect, useRef } from 'react'
import { onlineManager } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { leerCola } from '@/features/venta-sin-senal/lib/cola'
import { useColaDelUsuario } from '@/features/venta-sin-senal/hooks/useVentasSinSenal'
import { descartarConReintento } from '@/features/venta-nueva/lib/descartarConReintento'
import { borradorEnUso, hayCreacionVigente } from '@/features/venta-nueva/lib/ventaEnCurso'
import { useDescartarBorradorVenta, type BorradorVenta, type useBorradoresVentaMios } from '@/libs/api-client/ventas'
import { esBorradorVacioAbandonado } from '../lib/borradorVacio'

/** Mientras una venta espera que nazca su borrador, cualquiera puede ser: el servidor puede devolverle una fila que ya existe. */
const enUso = (id: string) => borradorEnUso(id) || hayCreacionVigente()

/**
 * Los borradores que se muestran: sin los que quedaron en 0 y abandonados (`esBorradorVacioAbandonado`), que además se
 * borran del servidor en segundo plano. Ocultarlos no alcanza: manda solo los 5 más nuevos, y los vacíos tapan a los otros.
 * Se borra solo con una respuesta recién llegada (nunca con lo guardado en el teléfono) y una vez por borrador.
 */
export function useBorradoresSinVacios(query: ReturnType<typeof useBorradoresVentaMios>): BorradorVenta[] {
  const { data, dataUpdatedAt, isFetchedAfterMount, isFetching, isError } = query
  const usuarioId = useAuthStore((s) => s.user?.id)
  const cola = useColaDelUsuario()
  const { mutateAsync: descartar } = useDescartarBorradorVenta()
  const intentados = useRef(new Set<string>())
  const recienLlegado = isFetchedAfterMount && !isFetching && !isError

  useEffect(() => {
    if (!recienLlegado || !Array.isArray(data)) return
    void (async () => {
      for (const b of data) {
        // Se mira de nuevo antes de cada uno: entre un borrado y el otro pudo empezar una venta, cortarse la señal o cambiar el usuario.
        if (!onlineManager.isOnline() || useAuthStore.getState().user?.id !== usuarioId) return
        if (intentados.current.has(b.id)) continue
        if (!esBorradorVacioAbandonado(b, { leidoEn: dataUpdatedAt, enUso: enUso(b.id), cola: leerCola(usuarioId) })) continue
        intentados.current.add(b.id)
        await descartarConReintento(descartar, b.id)
      }
    })()
  }, [recienLlegado, data, dataUpdatedAt, usuarioId, descartar])

  if (!Array.isArray(data)) return []
  return data.filter((b) => !esBorradorVacioAbandonado(b, { leidoEn: dataUpdatedAt, enUso: enUso(b.id), cola }))
}
