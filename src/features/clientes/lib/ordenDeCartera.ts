import type { SocioListDto } from '@/libs/api-client/types'

/** El orden en que el servidor los dio (por dirección), con los que no tienen dirección al final. */
export function enOrdenDeCartera(clientes: readonly SocioListDto[]): SocioListDto[] {
  const conDireccion = clientes.filter(c => c.direccion?.trim())
  return [...conDireccion, ...clientes.filter(c => !c.direccion?.trim())]
}
