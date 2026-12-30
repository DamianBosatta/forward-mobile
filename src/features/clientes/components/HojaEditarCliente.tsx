import type { PasoDeEdicion } from '@/features/socios/lib/edicion'

export interface HojaEditarClienteProps {
  id: string
  /** Null: la hoja está cerrada. */
  paso: PasoDeEdicion | null
  onClose: () => void
}

/** Hoja de edición del cliente. Esqueleto con el contrato; el contenido es de la tarea T5. */
export function HojaEditarCliente(_props: HojaEditarClienteProps): React.ReactElement | null {
  return null
}
