import { Alert, Platform } from 'react-native'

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
 * hay anfitrión montado (tests, o antes de montar) cae al aviso nativo con los mismos argumentos. En iPhone siempre va el
 * nativo: la ventana de la app es solo para Android.
 */
export function avisar(...args: ArgumentosDeAviso): void {
  if (anfitrion && Platform.OS !== 'ios') anfitrion(...args)
  else Alert.alert(...args)
}
