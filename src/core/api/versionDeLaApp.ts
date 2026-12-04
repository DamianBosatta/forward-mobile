import Constants from 'expo-constants'

/** MF-07 (auditoría 10): la versión instalada viaja en cada pedido para que el servidor sepa qué app le habla. */
export const ENCABEZADO_VERSION_DE_LA_APP = 'X-App-Version'

/** Una versión de la forma 1.2.3 o 1.2.3-beta.4: lo demás (vacío, espacios, sin sentido) no se manda. */
const VERSION_VALIDA = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$/

export function versionDeLaApp(): string | null {
  const version = Constants.expoConfig?.version
  return typeof version === 'string' && VERSION_VALIDA.test(version) ? version : null
}

/**
 * Pone `X-App-Version` en un pedido saliente. Solo informa: el chequeo de versión mínima sigue apagado (el servidor no
 * rechaza ni cambia nada según este dato) y un encabezado puesto a mano en el pedido se respeta.
 */
export function ponerEncabezadoDeVersion(headers: Headers) {
  const version = versionDeLaApp()
  if (version && !headers.has(ENCABEZADO_VERSION_DE_LA_APP)) headers.set(ENCABEZADO_VERSION_DE_LA_APP, version)
}
