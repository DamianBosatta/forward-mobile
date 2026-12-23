import { AppState } from 'react-native'

/**
 * Pedidos que no dependen de los relojes de JS. Con la pantalla apagada Android no corre ningún `setTimeout` (React Native
 * los mueve con los cuadros de la pantalla), y el `fetch` de React Native entrega la respuesta dentro de uno: el servidor
 * contesta y la promesa queda esperando hasta que alguien prende el teléfono. Los avisos de `XMLHttpRequest` son nativos y
 * llegan igual.
 */

/** Opciones de `fetchWithTimeout`: las de fetch más cómo se hace el pedido. */
export interface OpcionesDeTransporte extends RequestInit {
  /**
   * `true`: siempre sin relojes (puede salir con la pantalla prendida y contestarse con ella apagada). `false`: nunca (lo
   * que se lee como archivo). Sin él, solo con la app en segundo plano.
   */
  sinReloj?: boolean
}

/** Si el pedido va por {@link pedirSinReloj}. Solo texto: un `FormData` o un archivo sigue por `fetch`. */
export function vaSinReloj({ sinReloj, body }: OpcionesDeTransporte): boolean {
  if (body != null && typeof body !== 'string') return false
  return sinReloj ?? AppState.currentState === 'background'
}

/** Una respuesta con estos estados no admite cuerpo: `Response` tira si se le pasa uno. */
const SIN_CUERPO = new Set([204, 205, 304])

// Los mismos dos errores que da `fetchWithTimeout` con `fetch`: los reconoce `errores.ts`.
const cortado = () => Object.assign(new Error('Aborted'), { name: 'AbortError' })
const fallaDeRed = () => new TypeError('Network request failed')

function encabezadosDe(crudos: string | null): Headers {
  const headers = new Headers()
  for (const linea of (crudos ?? '').split(/\r?\n/)) {
    const corte = linea.indexOf(':')
    if (corte > 0) headers.append(linea.slice(0, corte).trim(), linea.slice(corte + 1).trim())
  }
  return headers
}

/** Como `fetch` para un pedido de texto, con el plazo que cuenta el sistema (`xhr.timeout`). La respuesta llega entera. */
export function pedirSinReloj(url: string, { method = 'GET', headers, body, signal }: RequestInit, plazoMs: number): Promise<Response> {
  return new Promise<Response>((resolve, reject) => {
    if (signal?.aborted) {
      reject(cortado())
      return
    }
    const xhr = new XMLHttpRequest()
    const empezo = Date.now()
    const cancelar = () => {
      reject(cortado())
      xhr.abort()
    }
    const soltar = () => signal?.removeEventListener('abort', cancelar)
    const fallar = (error: Error) => {
      soltar()
      reject(error)
    }

    xhr.onload = () => {
      soltar()
      // Un error acá adentro no lo ve nadie y dejaría la promesa esperando para siempre.
      try {
        const { status, statusText } = xhr
        resolve(new Response(SIN_CUERPO.has(status) ? null : xhr.responseText, {
          status, statusText, headers: encabezadosDe(xhr.getAllResponseHeaders()),
        }))
      } catch {
        reject(fallaDeRed())
      }
    }
    // Android avisa el plazo vencido como un error cualquiera (`callTimeout` de OkHttp): se distingue por el tiempo.
    xhr.onerror = () => fallar(Date.now() - empezo >= plazoMs ? cortado() : fallaDeRed())
    xhr.ontimeout = () => fallar(cortado())
    xhr.onabort = () => fallar(cortado())

    signal?.addEventListener('abort', cancelar)
    try {
      xhr.open(method, url, true)
      xhr.timeout = plazoMs
      new Headers(headers).forEach((valor, nombre) => xhr.setRequestHeader(nombre, valor))
      xhr.send(body as string | null | undefined)
    } catch (e) {
      fallar(e instanceof Error ? e : fallaDeRed())
    }
  })
}
