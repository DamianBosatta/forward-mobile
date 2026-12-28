import { Alert } from 'react-native'

/** Lo mismo que recibe el aviso nativo: `(título, mensaje?, botones?, opciones?)`. */
export type ArgumentosDeAviso = Parameters<typeof Alert.alert>
/** Lo dibuja `AvisoDeAppHost`, montado en `app/_layout.tsx`. */
export type AnfitrionDeAvisos = (...args: ArgumentosDeAviso) => void

let anfitrion: AnfitrionDeAvisos | null = null

/** El anfitrión se anota al montarse; devuelve cómo borrarse. */
export function registrarAnfitrionDeAvisos(a: AnfitrionDeAvisos): () => void {
  anfitrion = a
  return () => { if (anfitrion === a) anfitrion = null }
}

/**
 * El aviso de la app, llamable desde cualquier lado (también `.ts` sin pantalla). Se usa igual que `Alert.alert`; si no
 * hay anfitrión montado (tests, o antes de montar) cae al aviso nativo con los mismos argumentos.
 */
export function avisar(...args: ArgumentosDeAviso): void {
  if (anfitrion) anfitrion(...args)
  else Alert.alert(...args)
}
