import { mediosOperables } from '../lib/mediosOperables'

const EFECTIVO = { id: 'ef', requiereCaja: true, esCheque: false }
const BANCO = { id: 'tr', requiereCaja: false, esCheque: false, cuentaPropiaDefaultId: 'cp-galicia' }
const SIN_DEFAULT = { id: 'dep', requiereCaja: false, esCheque: false }
const CHEQUE = { id: 'ch', requiereCaja: false, esCheque: true }
const TARJETA = { id: 'tj', requiereCaja: false, esCheque: false, comisionPorcentaje: 3, diasAcreditacion: 2 }
const MEDIOS = [EFECTIVO, BANCO, SIN_DEFAULT, CHEQUE, TARJETA]
const CAJA = { esCuentaCajaEfectivo: true }
const GALICIA = { esCuentaCajaEfectivo: false }
const ids = (m: { id?: string | null }[]) => m.map(x => x.id)

describe('mediosOperables (auditoría 11: banco, tarjeta y cartera quedan fuera de quien opera solo su depósito)', () => {
  it('con solo efectivo en la lista saca el cheque y el medio con cuenta por defecto; quedan efectivo, tarjeta y el medio sin default', () => {
    expect(ids(mediosOperables(MEDIOS, [CAJA], 'cliente'))).toEqual(['ef', 'dep', 'tj'])
  })
  it('con una cuenta que no es de efectivo no saca nada', () => {
    expect(ids(mediosOperables(MEDIOS, [CAJA, GALICIA], 'cliente'))).toEqual(ids(MEDIOS))
  })
  it('lista cargando (undefined) o vacía: no saca nada, decide el servidor', () => {
    expect(ids(mediosOperables(MEDIOS, undefined, 'cliente'))).toEqual(ids(MEDIOS))
    expect(ids(mediosOperables(MEDIOS, [], 'cliente'))).toEqual(ids(MEDIOS))
  })
  it('conserva el medio elegido aunque no sea operable', () => {
    expect(ids(mediosOperables(MEDIOS, [CAJA], 'cliente', 'ch'))).toEqual(['ef', 'ch', 'dep', 'tj'].sort((a, b) => ids(MEDIOS).indexOf(a) - ids(MEDIOS).indexOf(b)))
  })
  it('en un pago a un proveedor la tarjeta con comisión no entra al acreditarse: sigue la regla de su cuenta por defecto', () => {
    const conDefault = { ...TARJETA, cuentaPropiaDefaultId: 'cp-galicia' }
    expect(ids(mediosOperables([conDefault], [CAJA], 'cliente'))).toEqual(['tj'])
    expect(ids(mediosOperables([conDefault], [CAJA], 'proveedor'))).toEqual([])
  })
})
