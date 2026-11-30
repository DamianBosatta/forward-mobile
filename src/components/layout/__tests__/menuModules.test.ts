import { MENU, esChofer, esRutaActiva, type MenuItem } from '../menuModules'

const items = MENU.flatMap((g) => g.items)
const porId = (id: string) => items.find((i) => i.id === id) as MenuItem

describe('Catálogo y Stock como entradas separadas (lámina ModMenu)', () => {
  it('son dos entradas: Catálogo con MOD_CATALOGO y Stock con MOD_STOCK, sin capacidades', () => {
    const catalogo = porId('catalogo')
    const stock = porId('stock')
    expect([catalogo.label, stock.label]).toEqual(['Catálogo', 'Stock'])
    expect(catalogo.appModule).toBe('MOD_CATALOGO')
    expect(stock.appModule).toBe('MOD_STOCK')
    expect(catalogo.capacidad).toBeUndefined()
    expect(stock.capacidad).toBeUndefined()
    expect(catalogo.href).toBe('/(tabs)/inventario')
    expect(stock.href).toBe('/(tabs)/inventario/stock')
  })

  it('en Stock solo se resalta Stock; en Catálogo solo Catálogo', () => {
    expect(esRutaActiva(porId('stock'), 'inventario/stock')).toBe(true)
    expect(esRutaActiva(porId('catalogo'), 'inventario/stock')).toBe(false)
    expect(esRutaActiva(porId('catalogo'), 'inventario/index')).toBe(true)
    expect(esRutaActiva(porId('stock'), 'inventario/index')).toBe(false)
  })
})

describe('esChofer: el depósito y la oficina de logística no son el chofer (F718)', () => {
  const lee = (m: string, a: string) => m === 'MOD_VIAJES' && a === 'read'
  it('quien solo lee viajes es el chofer', () => {
    expect(esChofer(lee, () => false)).toBe(true)
  })
  it('con operar depósito o armar viajes deja de serlo', () => {
    expect(esChofer(lee, c => c === 'CAP_OPERAR_DEPOSITO')).toBe(false)
    expect(esChofer(lee, c => c === 'CAP_ARMAR_VIAJES')).toBe(false)
  })
  it('sin pasar capacidades se comporta como siempre', () => {
    expect(esChofer(lee)).toBe(true)
    expect(esChofer((m, a) => a === 'read' || (m === 'MOD_VENTAS' && a === 'create'))).toBe(false)
  })
})
