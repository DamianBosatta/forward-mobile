import { textoCantidad } from '../cliente'
import { textoCantidadProveedores } from '@/features/proveedores/lib/proveedor'

/** MV-14: un solo contador "N de M" para las listas de clientes, cuentas y proveedores, con singular y plural. */
describe('textoCantidad', () => {
  it('con un solo registro dice "1 de 1 cliente", en singular', () => {
    expect(textoCantidad(1, 1)).toBe('1 de 1 cliente')
  })

  it('con varios dice "N de M clientes"', () => {
    expect(textoCantidad(2, 142)).toBe('2 de 142 clientes')
    expect(textoCantidad(0, 0)).toBe('0 de 0 clientes')
  })

  it('las listas de proveedores usan la misma función con su sustantivo', () => {
    expect(textoCantidadProveedores(1, 1)).toBe('1 de 1 proveedor')
    expect(textoCantidadProveedores(1, 48)).toBe('1 de 48 proveedores')
    expect(textoCantidad(3, 5, 'proveedor', 'proveedores')).toBe('3 de 5 proveedores')
  })
})
