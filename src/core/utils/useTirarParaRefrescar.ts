import { useCallback, useRef, useState } from 'react'

/**
 * Tirar para refrescar (MR-09) cuando la consulta no expone `isRefetching` (los hooks de catálogo y stock devuelven
 * solo `refetch`): `refrescando` queda prendido mientras corre `recargar` y se apaga al terminar, salga bien o mal.
 * Va en el `RefreshControl` de la lista: `<RefreshControl refreshing={refrescando} onRefresh={refrescar} />`.
 */
export function useTirarParaRefrescar(recargar: () => unknown): { refrescando: boolean; refrescar: () => Promise<void> } {
  const [refrescando, setRefrescando] = useState(false)
  const ultima = useRef(recargar)
  ultima.current = recargar
  const refrescar = useCallback(async () => {
    setRefrescando(true)
    try {
      await ultima.current()
    } catch {
      // El error lo muestra la propia consulta (estado de error o aviso de lo guardado); acá solo se apaga el giro.
    } finally {
      setRefrescando(false)
    }
  }, [])
  return { refrescando, refrescar }
}
