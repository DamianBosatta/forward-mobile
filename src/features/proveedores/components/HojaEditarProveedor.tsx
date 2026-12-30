import type { PasoDeEdicion } from '@/features/socios/lib/edicion'

export interface HojaEditarProveedorProps {
  id: string
  /** Null: la hoja está cerrada. */
  paso: PasoDeEdicion | null
  onClose: () => void
}

/** Hoja de edición del proveedor. Esqueleto con el contrato; el contenido es de la tarea T5. */
export function HojaEditarProveedor(_props: HojaEditarProveedorProps): React.ReactElement | null {
  return null
}
