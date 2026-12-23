import { useEnvioJornada } from '../hooks/useEnvioJornada'

/** Sin pantalla: mantiene la jornada al día mientras la app está abierta. Montado en `app/_layout`. */
export function EnvioJornada() {
  useEnvioJornada()
  return null
}
