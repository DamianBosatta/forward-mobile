import { useMemo } from 'react'
import { useSocios } from '@/libs/api-client/socios'
import { canonizarCuit, cuitEsValido } from '@/libs/reglas'
import { useDebouncedValue } from '@/core/hooks/useDebouncedValue'
import type { TipoSocio } from '../lib/tipos'

export interface SocioConMismoCuit { id: string; razonSocial: string; tipo: TipoSocio; mismoLado: boolean }

/**
 * Looks for an active socio with the CUIT being typed, in either side (same lookup as the web's `useSocioConMismoCuit`).
 * Only a complete, valid CUIT is searched, after the user stops typing. The same side blocks the save; the other side only informs.
 */
export function useSocioConMismoCuit(cuit: string, tipo: TipoSocio): SocioConMismoCuit | null {
  const canonico = useDebouncedValue(canonizarCuit(cuit), 400)
  const buscar = canonico.length === 11 && cuitEsValido(canonico)
  const { data } = useSocios({ activo: true, search: buscar ? canonico : '', pageSize: 5 }, { enabled: buscar })
  return useMemo(() => {
    if (!buscar || canonizarCuit(cuit) !== canonico) return null
    const hallado = data?.items?.find(s => canonizarCuit(s.cuit ?? '') === canonico)
    if (!hallado) return null
    const ladoDelHallado: TipoSocio = hallado.tipo === 'Proveedor' ? 'proveedor' : 'cliente'
    return { id: hallado.id, razonSocial: hallado.razonSocial ?? '', tipo: ladoDelHallado, mismoLado: ladoDelHallado === tipo }
  }, [buscar, cuit, canonico, data, tipo])
}
