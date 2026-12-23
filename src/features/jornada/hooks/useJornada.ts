import { useMemo, useSyncExternalStore } from 'react'
import { diaArgentina } from '@/core/utils/fecha'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { leerJornada, suscribirJornada, textoDeJornada } from '../lib/estadoJornada'
import { useUiJornada } from '../lib/uiJornada'

/** La jornada de quien está en sesión, para las pantallas. */
export function useJornada() {
  const usuarioId = useAuthStore((s) => s.user?.id)
  const texto = useSyncExternalStore(suscribirJornada, () => textoDeJornada(usuarioId))
  // El reloj lo mueve `EnvioJornada` y no el foco de la pantalla: esto también se usa fuera del navegador (hoja, avisos).
  const tic = useUiJornada((s) => s.tic)
  const ahora = Date.now()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const estado = useMemo(() => leerJornada(usuarioId), [usuarioId, texto, tic])
  const soloConsultarEl = useUiJornada((s) => s.soloConsultarEl)
  const fallaGps = useUiJornada((s) => s.fallaGps)
  const { jornada, cierre, avisoCierre, requiere } = estado
  return {
    usuarioId,
    ahora,
    jornada,
    cierre,
    avisoCierre,
    fallaGps,
    /** Has to start it to take a pedido, turn a presupuesto into one, or collect. A presupuesto does not ask for it. */
    falta: requiere && !jornada,
    soloConsulta: soloConsultarEl === diaArgentina(ahora),
  }
}
