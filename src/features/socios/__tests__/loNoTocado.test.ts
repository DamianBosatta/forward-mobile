import { conflictos, conLoNoTocado, resolverConflictos } from '../lib/loNoTocado'

const cargado = { telefono: '1', email: 'a@x.com', lista: [{ dia: 1 }, { dia: 2 }] }

describe('conflictos: los campos tocados que otra persona también cambió', () => {
  it('lo tocado, distinto de lo cargado y de lo escrito', () => {
    expect(conflictos(cargado, { ...cargado, telefono: '2' }, { ...cargado, telefono: '3' })).toEqual(['telefono'])
  })

  it.each([
    ['nadie más lo cambió', { telefono: '2' }, {}],
    ['la otra persona cambió otro campo', { telefono: '2' }, { email: 'b@x.com' }],
    ['las dos escribieron lo mismo', { telefono: '2' }, { telefono: '2' }],
    ['solo difieren los espacios de las puntas', { telefono: '1 ' }, { telefono: '3' }],
    ['no lo tocó', {}, { telefono: '3' }],
  ])('no hay si %s', (_caso, mio, ajeno) => {
    expect(conflictos(cargado, { ...cargado, ...mio }, { ...cargado, ...ajeno })).toEqual([])
  })

  it('una lista es un solo campo, aunque cada uno haya cambiado otra fila', () => {
    expect(conflictos(cargado, { ...cargado, lista: [{ dia: 1 }, { dia: 5 }] }, { ...cargado, lista: [{ dia: 6 }, { dia: 2 }] })).toEqual(['lista'])
  })
})

describe('resolverConflictos: lo elegido queda y no se vuelve a preguntar', () => {
  const datos = { ...cargado, telefono: '2', email: 'mio@x.com' }
  const guardado = { ...cargado, telefono: '3', email: 'otro@x.com' }
  const r = resolverConflictos(cargado, datos, guardado, { telefono: 'mio', email: 'guardado' })

  it('conserva lo mío donde lo elegí y toma lo guardado en el resto', () => {
    expect(r.datos).toEqual({ ...cargado, telefono: '2', email: 'otro@x.com' })
    expect(conLoNoTocado(r.cargado, r.datos, guardado)).toEqual({ ...cargado, telefono: '2', email: 'otro@x.com' })
  })

  it('sobre lo mismo ya no hay conflicto; si lo cambian otra vez, sí', () => {
    expect(conflictos(r.cargado, r.datos, guardado)).toEqual([])
    expect(conflictos(r.cargado, r.datos, { ...guardado, telefono: '4' })).toEqual(['telefono'])
  })
})
