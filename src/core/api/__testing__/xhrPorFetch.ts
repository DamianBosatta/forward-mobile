/**
 * La renovación del token va siempre por `XMLHttpRequest`. Un test que ya simula el servidor con `global.fetch` importa este
 * archivo y ese pedido le llega a su mismo `fetch`, con el mismo método, encabezados y cuerpo.
 */
class XhrPorFetch {
  timeout = 0
  status = 0
  statusText = ''
  responseText = ''
  onload?: () => void
  onerror?: () => void
  onabort?: () => void
  private metodo = ''
  private url = ''
  private headers = new Headers()
  open(metodo: string, url: string) { this.metodo = metodo; this.url = url }
  setRequestHeader(nombre: string, valor: string) { this.headers.set(nombre, valor) }
  getAllResponseHeaders() { return 'content-type: application/json\r\n' }
  abort() { this.onabort?.() }
  async send(body: string | null) {
    try {
      const r = await global.fetch(this.url, { method: this.metodo, headers: this.headers, body })
      this.status = r.status
      // Los servidores simulados suelen traer solo `json()`; si tira, el cuerpo no se podía leer.
      this.responseText = await (typeof r.text === 'function' ? r.text() : r.json().then(JSON.stringify, () => 'ilegible'))
    } catch {
      this.onerror?.()
      return
    }
    this.onload?.()
  }
}
global.XMLHttpRequest = XhrPorFetch as unknown as typeof XMLHttpRequest

export {}
