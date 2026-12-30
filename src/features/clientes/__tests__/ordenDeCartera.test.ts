import { enOrdenDeCartera } from '../lib/ordenDeCartera'
import { clienteDeLista } from '../__testing__/ayuda'

const con = (id: string, direccion?: string) => clienteDeLista({ id, direccion })
const ids = (lista: { id: string }[]) => lista.map(c => c.id)

describe('enOrdenDeCartera', () => {
  it('conserva el orden del servidor y deja al final los que no tienen dirección', () => {
    expect(ids(enOrdenDeCartera([con('1', undefined), con('2', 'Belgrano 1'), con('3', '  '), con('4', 'Álvarez 12')]))).toEqual(['2', '4', '1', '3'])
  })

  it('sin clientes no hay filas', () => {
    expect(enOrdenDeCartera([])).toEqual([])
  })
})
