import { useCallback, useEffect, useRef, useState } from 'react'
import { useCrearDireccionEntrega, useDireccionesEntrega, type DireccionEntrega } from '@/libs/api-client/direcciones-entrega'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { datosDeDireccion, type FormDireccionNueva } from '@/features/clientes/lib/direccion'
import { direccionInicial } from '../lib/direccionEntrega'

/**
 * "¿Adónde va?" de la venta: las direcciones de entrega del cliente, la elegida y alta de una nueva (S2, S5, S9).
 * Arranca con la que ya tenía la venta (editar, retomar) o con la principal; lo elegido por el vendedor gana.
 * Agregar una dirección la deja elegida. Editar o borrar direcciones existentes no pasa por acá (S5).
 */
export function useDireccionEntregaVenta(clienteId: string | undefined) {
  const consulta = useDireccionesEntrega(clienteId)
  const crear = useCrearDireccionEntrega(clienteId)
  const [guardadaId, setGuardadaId] = useState<string | null>(null)
  const [elegidaId, setElegidaId] = useState<string | null>(null)
  const [errorAlAgregar, setErrorAlAgregar] = useState<string | null>(null)

  // Otro cliente: lo guardado y lo elegido eran de las direcciones del anterior.
  const anterior = useRef(clienteId)
  useEffect(() => {
    if (anterior.current && clienteId !== anterior.current) { setGuardadaId(null); setElegidaId(null); setErrorAlAgregar(null) }
    anterior.current = clienteId
  }, [clienteId])

  const lista: DireccionEntrega[] = consulta.data ?? []
  const inicial = direccionInicial(lista, guardadaId)
  // Lo elegido solo vale mientras siga entre las del cliente; si no, vuelve la de partida.
  const elegidaVigente = elegidaId && lista.some((d) => d.id === elegidaId) ? elegidaId : null
  const id = elegidaVigente ?? inicial.id
  const elegida = lista.find((d) => d.id === id)

  const agregar = useCallback(async (f: FormDireccionNueva): Promise<boolean> => {
    setErrorAlAgregar(null)
    try {
      const nuevoId = await crear.mutateAsync(datosDeDireccion(f))
      // La lista se vuelve a pedir; hasta que llegue, la nueva queda elegida por su id.
      setElegidaId(nuevoId)
      return true
    } catch (e) {
      setErrorAlAgregar(mensajeDelServidor(e, 'No se pudo guardar la dirección.'))
      return false
    }
  }, [crear])

  return {
    lista,
    cargando: consulta.isLoading,
    error: consulta.isError && consulta.data === undefined,
    reintentar: () => { void consulta.refetch() },
    id,
    elegida,
    elegir: (nuevoId: string) => setElegidaId(nuevoId),
    /** La dirección que traía la venta (editar o retomar); sin ella, la principal. */
    hidratar: (idGuardada: string | null | undefined) => { setGuardadaId(idGuardada ?? null); setElegidaId(null) },
    guardadaInactiva: inicial.guardadaInactiva && elegidaVigente === null,
    agregar,
    agregando: crear.isPending,
    errorAlAgregar,
    limpiarErrorAlAgregar: () => setErrorAlAgregar(null),
  }
}

export type DireccionEntregaVenta = ReturnType<typeof useDireccionEntregaVenta>
