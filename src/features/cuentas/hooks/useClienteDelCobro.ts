import { useState } from 'react'
import type { useSocio } from '@/libs/api-client/socios'

type Cliente = NonNullable<ReturnType<typeof useSocio>['data']>

/**
 * El cliente (o proveedor) con el que se pinta el cobro. Ya registrado, el comprobante sigue a la vista con el último que
 * se cargó aunque después el servidor lo rechace (403 o 404: `crearQueryClient` tira ese dato): taparlo con un error haría
 * cobrar dos veces. Sin registrar, un cliente rechazado no se usa. `socioId` no cambia: cada cliente monta su formulario.
 */
export function useClienteDelCobro(cargado: Cliente | undefined, registrado: boolean): Cliente | undefined {
  const [ultimo, setUltimo] = useState(cargado)
  if (cargado && cargado !== ultimo) setUltimo(cargado)
  return cargado ?? (registrado ? ultimo : undefined)
}
