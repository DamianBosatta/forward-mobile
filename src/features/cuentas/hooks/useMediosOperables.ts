import { useMemo } from 'react'
import { usePermissions } from '@/core/auth/RequirePermission'
import { useCuentasOperables, type MedioDePago } from '../api/cobros'
import type { Contraparte } from '../lib/contraparte'
import { mediosOperables } from '../lib/mediosOperables'

/**
 * Los medios de un cobro o un pago que el usuario puede completar (auditoría 11): los que cargó `useMediosDeCobro`
 * menos los que el servidor le rechazaría con 403 (ver `mediosOperables`). `cargando`: la lista de cuentas todavía no
 * llegó, y mientras tanto no se saca nada. El servidor sigue decidiendo.
 */
export function useMediosOperables(medios: MedioDePago[] | undefined, contraparte: Contraparte, seleccionadoId?: string | null) {
  const { canDo } = usePermissions()
  const cuentas = useCuentasOperables(canDo('MOD_PAGOS', 'create'))
  const operables = useMemo(
    () => mediosOperables(medios ?? [], cuentas.data, contraparte, seleccionadoId),
    [medios, cuentas.data, contraparte, seleccionadoId],
  )
  return { operables, cargando: cuentas.isLoading }
}
