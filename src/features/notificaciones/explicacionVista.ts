import { storage } from '@/core/utils/storage'

/** Marca de este teléfono: la tarjeta "Te avisamos cuando autoricen tus ventas" ya se mostró y se cerró. */
export const CLAVE_EXPLICACION_DE_PUSH_VISTA = 'push-explicacion-vista'

/** La tarjeta sale una sola vez por teléfono: cualquier cierre (Activar o Ahora no) la da por vista para siempre. */
export const explicacionDePushVista = (): boolean => storage.getString(CLAVE_EXPLICACION_DE_PUSH_VISTA) === '1'

export const marcarExplicacionDePushVista = (): void => {
  storage.set(CLAVE_EXPLICACION_DE_PUSH_VISTA, '1')
}
