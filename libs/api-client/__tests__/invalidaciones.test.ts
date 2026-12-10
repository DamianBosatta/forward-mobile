import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { CLAVE_CATALOGO } from '@/features/venta-nueva/hooks/useCatalogoVenta'
import { invalidarCatalogoDeVenta, invalidarPorAvisos, invalidarPorCambioDeCompra, invalidarPorCambioDeSocio, invalidarPorCambioDeVenta, invalidarPorEntidad, invalidarStock, refrescarAlReconectar, refrescarMarcadas, refrescarVencidas } from '../invalidaciones'

const nuevo = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
const sembrar = (qc: QueryClient, ...claves: unknown[][]) => claves.forEach((k) => qc.setQueryData(k, { ok: true }))
const vieja = (qc: QueryClient, k: unknown[]) => qc.getQueryCache().find({ queryKey: k, exact: true })!.state.isInvalidated

describe('invalidarPorEntidad: un tipo del backend refresca lo que lo muestra', () => {
  const casos: [string, unknown[][]][] = [
    ['venta', [['ventas', 'list'], ['inicio', 'resumen']]],
    ['socio', [['socios', 'list']]],
    ['producto', [['productos', 'list']]],
    ['stock', [['stock', 'x']]],
    ['hojaRuta', [['logistica', 'hojas-ruta'], ['ventas', 'list']]],
    ['compra', [['compras', 'list']]],
    ['pago', [['ventas', 'list'], ['compras', 'list']]],
    ['caja', [['caja']]],
    ['tesoreria', [['tesoreria', 'x']]],
    ['cheque', [['tesoreria', 'x']]],
    // Tipos nuevos del backend (contrato PR-4, "Tipos nuevos"): mobile los suma a la regla central.
    ['rendicion', [['logistica', 'hojas-ruta'], ['tesoreria', 'x'], ['cuentas-corrientes', 'list']]],
    ['transferencia', [['stock', 'x'], ['stock-consulta', 'x']]],
    ['pedidoTransferencia', [['stock', 'x'], ['stock-consulta', 'x']]],
    ['listaPrecios', [['catalogo', 'listas-precios'], ['productos', 'list'], ['stock', 'x']]],
  ]
  it.each(casos)('%s', async (tipo, claves) => {
    const qc = nuevo()
    sembrar(qc, ...claves, ['otra-cosa'])
    await invalidarPorEntidad(qc, tipo, 'id-1')
    claves.forEach((k) => expect(vieja(qc, k)).toBe(true))
    expect(vieja(qc, ['otra-cosa'])).toBe(false)
  })

  it('id: null es todo ese tipo', async () => {
    const qc = nuevo()
    sembrar(qc, ['logistica', 'hoja-ruta', 'h1'], ['logistica', 'hoja-ruta', 'h2'])
    await invalidarPorEntidad(qc, 'hojaRuta', null)
    expect(vieja(qc, ['logistica', 'hoja-ruta', 'h1'])).toBe(true)
    expect(vieja(qc, ['logistica', 'hoja-ruta', 'h2'])).toBe(true)
  })

  it('un tipo desconocido no hace nada', async () => {
    const qc = nuevo()
    sembrar(qc, ['ventas', 'list'], ['socios', 'list'])
    await invalidarPorEntidad(qc, 'tipoNuevoDelBackend', 'x')
    expect(vieja(qc, ['ventas', 'list'])).toBe(false)
    expect(vieja(qc, ['socios', 'list'])).toBe(false)
  })
})

describe('catálogo completo de venta (MP-01): el stock lo parchea el aviso en vivo, no se vuelve a bajar', () => {
  const COMPLETO = [...CLAVE_CATALOGO]
  const COMPLETO_AJENO = [...CLAVE_CATALOGO, 'deposito-ajeno']
  const BUSQUEDA = ['productos', 'catalogoVenta', 'busqueda', 'mate']
  const sembrado = () => {
    const qc = nuevo()
    sembrar(qc, COMPLETO, COMPLETO_AJENO, BUSQUEDA, ['productos', 'list'], ['stock', 'x'], ['catalogo', 'infinite'])
    return qc
  }

  it.each(['venta', 'stock', 'transferencia', 'pedidoTransferencia', 'compra'])('el aviso de %s no invalida el catálogo completo, sí lo demás que muestra stock', async (tipo) => {
    const qc = sembrado()
    await invalidarPorEntidad(qc, tipo, 'id-1')
    expect(vieja(qc, COMPLETO)).toBe(false)
    expect(vieja(qc, COMPLETO_AJENO)).toBe(false)
    expect(vieja(qc, ['productos', 'list'])).toBe(true)
    expect(vieja(qc, ['stock', 'x'])).toBe(true)
    expect(vieja(qc, BUSQUEDA)).toBe(true)
  })

  it('invalidarStock tampoco lo invalida', async () => {
    const qc = sembrado()
    await invalidarStock(qc)
    expect(vieja(qc, COMPLETO)).toBe(false)
    expect(vieja(qc, COMPLETO_AJENO)).toBe(false)
  })

  it.each([
    ['venta', invalidarPorCambioDeVenta],
    ['compra', invalidarPorCambioDeCompra],
  ] as const)('MR-R9-01: mi propia %s deja vieja la caché del catálogo completo, sin volver a pedirlo ahora', async (_nombre, regla) => {
    const qc = sembrado()
    const pedidos = jest.fn(async () => ({ ok: true }))
    const observador = new QueryObserver(qc, { queryKey: COMPLETO, queryFn: pedidos, staleTime: 60_000, enabled: false })
    const baja = observador.subscribe(() => undefined)
    await regla(qc)
    expect(vieja(qc, COMPLETO)).toBe(true)
    expect(vieja(qc, COMPLETO_AJENO)).toBe(true)
    expect(pedidos).not.toHaveBeenCalled()
    baja()
  })

  it.each(['producto', 'listaPrecios'])('un cambio de %s sí invalida el catálogo completo (precios, estado, variantes)', async (tipo) => {
    const qc = sembrado()
    await invalidarPorEntidad(qc, tipo, 'id-1')
    expect(vieja(qc, COMPLETO)).toBe(true)
    expect(vieja(qc, COMPLETO_AJENO)).toBe(true)
  })

  it('invalidarCatalogoDeVenta (reconexión) invalida el catálogo completo propio y el ajeno, y nada más', async () => {
    const qc = sembrado()
    await invalidarCatalogoDeVenta(qc)
    expect(vieja(qc, COMPLETO)).toBe(true)
    expect(vieja(qc, COMPLETO_AJENO)).toBe(true)
    expect(vieja(qc, ['stock', 'x'])).toBe(false)
  })
})

describe('invalidarPorAvisos', () => {
  it('aplica cada aviso válido, descarta los mal formados y los repetidos', async () => {
    const qc = nuevo()
    sembrar(qc, ['ventas', 'list'], ['compras', 'list'])
    await invalidarPorAvisos(qc, [{ tipo: 'venta', id: 'a' }, { tipo: 'venta', id: 'a' }, null, 7, { id: 'z' }, { tipo: 'compra' }])
    expect(vieja(qc, ['ventas', 'list'])).toBe(true)
    expect(vieja(qc, ['compras', 'list'])).toBe(true)
  })

  it('algo que no es una lista no hace nada', async () => {
    const qc = nuevo()
    sembrar(qc, ['ventas', 'list'])
    await invalidarPorAvisos(qc, { tipo: 'venta' })
    expect(vieja(qc, ['ventas', 'list'])).toBe(false)
  })
})

describe('la venta que se está editando acá (el eco de su autoguardado)', () => {
  const propia = (id: string) => id === 'b9'
  const todas = (qc: QueryClient) => qc.getQueryCache().getAll()
  const RAICES = [
    'ventas', 'picking', 'logistica', 'notificaciones', 'inicio', 'stock', 'stock-consulta', 'catalogo', 'reportes', 'productos', 'cuentas-corrientes', 'socios', 'otra-cosa',
  ].map((raiz) => [raiz, 'x'])

  it('marca viejo exactamente lo mismo que refresca el aviso de otra venta', async () => {
    const marcadas = async (id: string) => {
      const qc = nuevo()
      sembrar(qc, ...RAICES, ['comisiones', 'simulacion', 'x'], [...CLAVE_CATALOGO])
      await invalidarPorAvisos(qc, [{ tipo: 'venta', id }], propia)
      return todas(qc).filter((q) => q.state.isInvalidated).map((q) => q.queryKey)
    }
    const deOtra = await marcadas('v1')
    expect(deOtra).toContainEqual(['ventas', 'x'])
    expect(deOtra).not.toContainEqual([...CLAVE_CATALOGO])
    expect(await marcadas('b9')).toEqual(deOtra)
  })

  it('no pide nada hasta `refrescarMarcadas`, que pide una vez lo montado y comparte lo que ya está en vuelo', async () => {
    const qc = nuevo()
    const pedir = jest.fn(async () => 1)
    const catalogo = jest.fn(async () => 1)
    const bajas = [
      new QueryObserver(qc, { queryKey: ['ventas', 'list'], queryFn: pedir, staleTime: Infinity }).subscribe(() => undefined),
      new QueryObserver(qc, { queryKey: [...CLAVE_CATALOGO], queryFn: catalogo, staleTime: Infinity }).subscribe(() => undefined),
    ]
    await new Promise((r) => setTimeout(r, 0))
    for (let i = 0; i < 5; i++) await invalidarPorAvisos(qc, [{ tipo: 'venta', id: 'b9' }], propia)
    expect(pedir).toHaveBeenCalledTimes(1)
    await invalidarPorCambioDeVenta(qc)
    expect(pedir).toHaveBeenCalledTimes(2)
    // Ya se trajo: no queda nada por pedir, y el catálogo completo (marcado viejo por la venta) no se baja entero.
    await refrescarMarcadas(qc)
    expect(pedir).toHaveBeenCalledTimes(2)
    await invalidarPorAvisos(qc, [{ tipo: 'venta', id: 'b9' }], propia)
    await Promise.all([refrescarVencidas(qc, [['ventas']]), refrescarMarcadas(qc)])
    expect(pedir).toHaveBeenCalledTimes(3)
    expect(catalogo).toHaveBeenCalledTimes(1)
    bajas.forEach((baja) => baja())
  })
})

describe('refrescarVencidas', () => {
  it('vuelve a pedir lo activo que venció y no lo que sigue fresco', async () => {
    const qc = nuevo()
    const vencida = jest.fn().mockResolvedValue(1)
    const fresca = jest.fn().mockResolvedValue(1)
    const u1 = new QueryObserver(qc, { queryKey: ['a'], queryFn: vencida, staleTime: 0 }).subscribe(() => undefined)
    const u2 = new QueryObserver(qc, { queryKey: ['b'], queryFn: fresca, staleTime: 60_000 }).subscribe(() => undefined)
    await new Promise((r) => setImmediate(r))
    vencida.mockClear(); fresca.mockClear()
    await refrescarVencidas(qc)
    expect(vencida).toHaveBeenCalledTimes(1)
    expect(fresca).not.toHaveBeenCalled()
    u1(); u2()
  })
})

// MP-03: reconectar el aviso en vivo ya no baja de nuevo todo lo que está montado: solo lo que venció; lo que
// no está montado queda marcado para pedirse al volver a abrirlo (no cuesta red).
describe('refrescarAlReconectar', () => {
  it('pide de nuevo lo montado que venció, no lo montado fresco, y marca vieja la consulta sin pantalla sin pedirla', async () => {
    const qc = nuevo()
    const vencida = jest.fn().mockResolvedValue(1)
    const fresca = jest.fn().mockResolvedValue(1)
    const sinPantalla = jest.fn().mockResolvedValue(1)
    const u1 = new QueryObserver(qc, { queryKey: ['a'], queryFn: vencida, staleTime: 0 }).subscribe(() => undefined)
    const u2 = new QueryObserver(qc, { queryKey: ['b'], queryFn: fresca, staleTime: 60_000 }).subscribe(() => undefined)
    await qc.fetchQuery({ queryKey: ['c'], queryFn: sinPantalla, staleTime: 60_000 })
    await new Promise((r) => setImmediate(r))
    vencida.mockClear(); fresca.mockClear(); sinPantalla.mockClear()

    await refrescarAlReconectar(qc)

    expect(vencida).toHaveBeenCalledTimes(1)
    expect(fresca).not.toHaveBeenCalled()
    expect(sinPantalla).not.toHaveBeenCalled()
    expect(vieja(qc, ['c'])).toBe(true)
    u1(); u2()
  })
})

describe('invalidarPorCambioDeSocio', () => {
  it('guardar condiciones de pago, vendedor o depósitos refresca socios y cuentas, y nada más', async () => {
    const qc = nuevo()
    sembrar(qc, ['socios', 'list'], ['cuentas-corrientes', 'list'], ['otra-cosa'])
    await invalidarPorCambioDeSocio(qc)
    expect(vieja(qc, ['socios', 'list'])).toBe(true)
    expect(vieja(qc, ['cuentas-corrientes', 'list'])).toBe(true)
    expect(vieja(qc, ['otra-cosa'])).toBe(false)
  })
})
