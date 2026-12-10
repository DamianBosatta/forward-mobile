import * as Sentry from '@sentry/react-native'
import { limpiarEvento, limpiarMigaDePan, limpiarTransaccion, vincularUsuarioASentry, rutaSinIds } from '../sentryPrivacidad'

jest.mock('@sentry/react-native', () => ({ setUser: jest.fn() }))

describe('limpiarMigaDePan (SEG-06)', () => {
  it('saca la query string de la url de una miga http y de la navegación', () => {
    const http = limpiarMigaDePan({ category: 'http', data: { url: 'https://api/x/Productos?busqueda=juan%20perez&page=2', method: 'GET' } })
    expect(http.data).toEqual({ url: 'https://api/x/Productos?<redacted>', method: 'GET' })
    const nav = limpiarMigaDePan({ category: 'navigation', data: { from: '/clientes?q=ana', to: '/ventas' } })
    expect(nav.data).toEqual({ from: '/clientes?<redacted>', to: '/ventas' })
  })

  it('no toca lo que no tiene query y no muta la miga original', () => {
    const miga = { category: 'ui.click', message: 'Button', data: { url: '/a?x=1' } }
    limpiarMigaDePan(miga)
    expect(miga.data.url).toBe('/a?x=1')
    expect(limpiarMigaDePan({ category: 'ui.click', message: 'Button' })).toEqual({ category: 'ui.click', message: 'Button' })
  })
})

describe('limpiarEvento (SEG-06)', () => {
  it('saca la query de la request, de los mensajes de excepción y de las migas del evento', () => {
    const e = limpiarEvento({
      type: undefined,
      request: { url: 'https://api/x?token=abc', query_string: 'token=abc' },
      exception: { values: [{ type: 'ApiError', value: 'fallo en /Clientes?busqueda=ana' }] },
      breadcrumbs: [{ category: 'http', data: { url: '/a?b=1' } }],
    } as never)
    expect(e.request).toEqual({ url: 'https://api/x?<redacted>' })
    expect(e.exception?.values?.[0].value).toBe('fallo en /Clientes?<redacted>')
    expect(e.breadcrumbs?.[0].data?.url).toBe('/a?<redacted>')
  })
})

describe('limpiarTransaccion (MS-R5-01)', () => {
  it('saca la query de la URL de cada span, de su descripción y de la transacción', () => {
    const t = limpiarTransaccion({
      type: 'transaction',
      transaction: 'GET /Productos?searchTerm=abc',
      spans: [{
        description: 'GET https://api/x/Productos?searchTerm=abc',
        data: { url: 'https://api/x/Productos?searchTerm=abc', 'http.url': 'https://api/x/Productos?searchTerm=abc', 'http.query': '?searchTerm=abc', 'http.method': 'GET' },
      }],
    } as never)
    expect(t.transaction).toBe('GET /Productos?<redacted>')
    const span = t.spans![0]!
    expect(span.description).toBe('GET https://api/x/Productos?<redacted>')
    expect(span.data).toEqual({ url: 'https://api/x/Productos?<redacted>', 'http.url': 'https://api/x/Productos?<redacted>', 'http.method': 'GET' })
    expect(JSON.stringify(t)).not.toContain('searchTerm=abc')
  })
})

describe('limpiarTransaccion: every URL attribute the SDK writes (MS-R6-01)', () => {
  const URL_CON_QUERY = 'https://api/x/Productos?searchTerm=abc'
  it('drops the query from url, http.url and url.full and removes http.query and http.fragment', () => {
    const t = limpiarTransaccion({
      type: 'transaction',
      spans: [{
        data: { url: URL_CON_QUERY, 'http.url': URL_CON_QUERY, 'url.full': URL_CON_QUERY, 'http.query': '?searchTerm=abc', 'http.fragment': '#frag?searchTerm=abc', 'http.method': 'GET' },
      }],
    } as never)
    expect(t.spans![0]!.data).toEqual({
      url: 'https://api/x/Productos?<redacted>',
      'http.url': 'https://api/x/Productos?<redacted>',
      'url.full': 'https://api/x/Productos?<redacted>',
      'http.method': 'GET',
    })
    expect(JSON.stringify(t)).not.toContain('searchTerm=abc')
  })
})

describe('screen timing: only route patterns leave the phone (S4)', () => {
  const UUID = '3f2b8c1e-9a4d-4e0b-8c55-1a2b3c4d5e6f'
  it('rutaSinIds replaces numeric, uuid and long hex segments and keeps patterns', () => {
    expect(rutaSinIds(`/ventas/${UUID}`)).toBe('/ventas/[id]')
    expect(rutaSinIds('/clientes/4821/editar')).toBe('/clientes/[id]/editar')
    expect(rutaSinIds('/ventas/[id]')).toBe('/ventas/[id]')
    expect(rutaSinIds('GET https://api/x/Ventas/4821/Items')).toBe('GET https://api/x/Ventas/[id]/Items')
    expect(rutaSinIds('/clientes?q=ana')).toBe('/clientes?<redacted>')
  })

  it('a navigation transaction keeps the pattern, the timings and drops ids, params and query', () => {
    const t = limpiarTransaccion({
      type: 'transaction',
      transaction: `/ventas/${UUID}?q=juan%20perez`,
      contexts: { trace: { data: {
        'route.name': `/ventas/${UUID}`, 'route.path': '/ventas/4821', 'route.url': `/ventas/4821?q=ana`,
        'route.params.id': '4821', 'route.params.q': 'juan perez', 'route.has_been_seen': true,
      } } },
      spans: [{ op: 'http.client', description: `GET https://api/x/Ventas/${UUID}/Items?busqueda=ana`, data: { url: `https://api/x/Ventas/${UUID}?busqueda=ana` } }],
      breadcrumbs: [{ category: 'navigation', data: { from: '/clientes/4821', to: `/ventas/${UUID}?q=ana` } }],
    } as never)
    expect(t.transaction).toBe('/ventas/[id]?<redacted>')
    expect(t.contexts?.trace?.data).toEqual({ 'route.name': '/ventas/[id]', 'route.path': '/ventas/[id]', 'route.has_been_seen': true })
    expect(t.spans![0]!.description).toBe('GET https://api/x/Ventas/[id]/Items?<redacted>')
    expect(t.breadcrumbs![0]!.data).toEqual({ from: '/clientes/[id]', to: '/ventas/[id]?<redacted>' })
    const todo = JSON.stringify(t)
    for (const dato of [UUID, '4821', 'juan', 'perez', 'ana', 'busqueda=']) expect(todo).not.toContain(dato)
  })
})

describe('vincularUsuarioASentry (OPS-05)', () => {
  const tienda = (inicial: { id: string } | null) => {
    let estado: { user: { id: string; nombre?: string } | null } = { user: inicial }
    const oyentes = new Set<(s: typeof estado) => void>()
    return {
      getState: () => estado,
      subscribe: (o: (s: typeof estado) => void) => { oyentes.add(o); return () => { oyentes.delete(o) } },
      poner: (u: typeof estado.user) => { estado = { user: u }; oyentes.forEach((o) => o(estado)) },
    }
  }
  beforeEach(() => (Sentry.setUser as jest.Mock).mockClear())

  it('manda solo el id al iniciar sesión y limpia al cerrarla', () => {
    const t = tienda(null)
    const baja = vincularUsuarioASentry(t as never)
    t.poner({ id: 'u1', nombre: 'Ana' })
    expect(Sentry.setUser).toHaveBeenLastCalledWith({ id: 'u1' })
    t.poner(null)
    expect(Sentry.setUser).toHaveBeenLastCalledWith(null)
    baja()
  })

  it('no repite la llamada si el id no cambió', () => {
    const t = tienda({ id: 'u1' })
    vincularUsuarioASentry(t as never)
    t.poner({ id: 'u1', nombre: 'Otro dato' })
    expect(Sentry.setUser).toHaveBeenCalledTimes(1)
  })
})
