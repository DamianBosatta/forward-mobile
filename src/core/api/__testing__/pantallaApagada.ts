import { setImmediate as macrotareaReal } from 'timers'

/**
 * El teléfono con la pantalla apagada: los relojes de JS no corren (relojes falsos de Jest que nadie avanza) y la red sí.
 * `fetch` se porta como el de React Native, que entrega la respuesta dentro de un `setTimeout`.
 */
export interface PedidoFalso { metodo: string; url: string; cuerpo: unknown; encabezados: Record<string, string>; plazoMs: number }
/** `null`: el servidor no contesta. `sinRed` y `plazo`: los avisos nativos; `plazoAndroid`: vence como un error cualquiera. */
export type RespuestaFalsa = { status: number; cuerpo?: unknown } | 'sinRed' | 'plazo' | 'plazoAndroid' | null

export const pedidosPorXhr: PedidoFalso[] = []
export const pedidosPorFetch: PedidoFalso[] = []
export const abortados = { cuantos: 0 }

const textoDe = (cuerpo: unknown) => (cuerpo === undefined ? '' : JSON.stringify(cuerpo))

export function instalarRed(servidor: (p: PedidoFalso) => RespuestaFalsa): void {
  pedidosPorXhr.length = 0
  pedidosPorFetch.length = 0
  abortados.cuantos = 0

  class XhrFalso {
    timeout = 0
    status = 0
    statusText = ''
    responseText = ''
    onload?: () => void
    onerror?: () => void
    ontimeout?: () => void
    onabort?: () => void
    private pedido: PedidoFalso = { metodo: '', url: '', cuerpo: null, encabezados: {}, plazoMs: 0 }
    open(metodo: string, url: string) { Object.assign(this.pedido, { metodo, url }) }
    setRequestHeader(nombre: string, valor: string) { this.pedido.encabezados[nombre.toLowerCase()] = valor }
    getAllResponseHeaders() { return 'content-type: application/json; charset=utf-8\r\nx-correlation-id: a:b\r\n' }
    abort() { abortados.cuantos++; this.onabort?.() }
    send(cuerpo: unknown) {
      Object.assign(this.pedido, { cuerpo, plazoMs: this.timeout })
      pedidosPorXhr.push(this.pedido)
      const r = servidor(this.pedido)
      void Promise.resolve().then(() => {
        // Sin plazo puesto el sistema no vence nunca.
        if (r === null || ((r === 'plazo' || r === 'plazoAndroid') && !(this.timeout > 0))) return
        if (r === 'sinRed') this.onerror?.()
        else if (r === 'plazo') this.ontimeout?.()
        else if (r === 'plazoAndroid') {
          jest.setSystemTime(Date.now() + this.timeout)
          this.onerror?.()
        } else {
          this.status = r.status
          this.responseText = textoDe(r.cuerpo)
          this.onload?.()
        }
      })
    }
  }
  global.XMLHttpRequest = XhrFalso as unknown as typeof XMLHttpRequest

  global.fetch = ((url: string, init: RequestInit = {}) => new Promise((resolve, reject) => {
    const pedido: PedidoFalso = { metodo: init.method ?? 'GET', url, cuerpo: init.body, encabezados: {}, plazoMs: 0 }
    pedidosPorFetch.push(pedido)
    const r = servidor(pedido)
    init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })))
    if (r === null) return
    setTimeout(() => {
      if (typeof r === 'string') reject(new TypeError('Network request failed'))
      else resolve(new Response(textoDe(r.cuerpo) || null, { status: r.status }))
    }, 0)
  })) as typeof fetch
}

/** Deja correr todo lo que no depende de un reloj de JS. */
export async function dejarCorrer(): Promise<void> {
  for (let i = 0; i < 30; i++) await new Promise<void>((listo) => { macrotareaReal(listo) })
}

/** Cómo terminó una promesa que puede no terminar nunca: nunca se la espera. */
export function seguir<T>(promesa: Promise<T>) {
  const estado: { fin: 'pendiente' | 'bien' | 'mal'; valor?: T; error?: unknown } = { fin: 'pendiente' }
  promesa.then((valor) => { Object.assign(estado, { fin: 'bien', valor }) }, (error: unknown) => { Object.assign(estado, { fin: 'mal', error }) })
  return estado
}
