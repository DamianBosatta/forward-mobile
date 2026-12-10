import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { refrescarMarcadas } from '@/libs/api-client/invalidaciones'

/** Los borradores que se están editando en esta pantalla. En minúsculas: el servidor puede mandar el Guid con otras mayúsculas. */
const enEdicion = new Set<string>()

/** Si el aviso en vivo de esa venta es, para este teléfono, el eco de su propio autoguardado. */
export const seEditaAca = (ventaId: string): boolean => enEdicion.has(ventaId.toLowerCase())

/**
 * Mientras se edita el borrador `ventaId`, los avisos en vivo de esa venta no vuelven a pedir las pantallas de abajo: el
 * servidor manda uno por cada autoguardado, también a quien lo guardó, y no dice de quién es. Al salir (se pasa
 * `undefined`, cambia el borrador o se desmonta la pantalla) se pide, una vez, lo que quedó marcado viejo.
 *
 * Se pasa el id solo con la pantalla a la vista: el menú lateral la deja montada, y ahí ya no se edita.
 */
export function useVentaEnEdicion(ventaId: string | undefined): void {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!ventaId) return
    const id = ventaId.toLowerCase()
    enEdicion.add(id)
    return () => {
      enEdicion.delete(id)
      // Después de este pase de efectos: las consultas de la pantalla que se cierra ya se soltaron, y la de abajo ya
      // pidió lo suyo al enfocarse (se comparte ese pedido).
      queueMicrotask(() => { void refrescarMarcadas(queryClient) })
    }
  }, [ventaId, queryClient])
}
