import { irA } from '../irA'

describe('irA', () => {
  const navegador = () => ({ push: jest.fn(), replace: jest.fn(), navigate: jest.fn() })

  it('empuja la ruta por defecto', () => {
    const r = navegador()
    irA(r, '/avisos')
    expect(r.push).toHaveBeenCalledWith('/avisos')
    expect(r.replace).not.toHaveBeenCalled()
  })

  it('reemplaza o navega cuando se lo pide, y no toca los otros', () => {
    const r = navegador()
    irA(r, '/(tabs)/compras', 'replace')
    irA(r, { pathname: '/(tabs)/proveedores/[id]', params: { id: 'p1' } }, 'navigate')
    expect(r.replace).toHaveBeenCalledWith('/(tabs)/compras')
    expect(r.navigate).toHaveBeenCalledWith({ pathname: '/(tabs)/proveedores/[id]', params: { id: 'p1' } })
    expect(r.push).not.toHaveBeenCalled()
  })
})
