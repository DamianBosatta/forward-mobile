/**
 * Pedido #8 (planilla del 20-12): en un cobro con varios medios, cada línea lleva su cuenta propia y su
 * comprobante (`PagoLineaInput.cuentaPropiaId` y `.comprobanteUrl`), no solo la primera.
 */
import { armarCobro, type FormCobro } from '../lib/cobro'
import { aplicarBorrador, borradorDe, formCobroVacio, quitarLinea } from '../lib/lineasCobro'
import { revalidarCobro } from '../hooks/revalidarCobro'

const FOTO = 'https://r2.forward/upload-comprobante/foto.jpg'
const transferencia = { medioPagoId: 'm-tr', esCheque: false, requiereCaja: false }
const efectivo = { medioPagoId: 'm-ef', esCheque: false, requiereCaja: true }

const combinado = (otro: FormCobro['otrosMedios'][number]): FormCobro => ({
  ...formCobroVacio(), ...transferencia, monto: '100', cuentaPropiaId: 'cp-galicia', otrosMedios: [otro],
})

describe('cuenta y comprobante por línea', () => {
  it('cada línea manda su propia cuenta y la otra línea, su comprobante', () => {
    const r = armarCobro('c1', combinado({ ...transferencia, monto: '50', cuentaPropiaId: 'cp-mp', comprobanteUrl: FOTO }))
    if ('error' in r) throw new Error(r.error)
    expect(r.payload.lineas).toEqual([
      { medioPagoId: 'm-tr', monto: 100, cuentaPropiaId: 'cp-galicia' },
      { medioPagoId: 'm-tr', monto: 50, cuentaPropiaId: 'cp-mp', comprobanteUrl: FOTO },
    ])
  })

  it('una línea de efectivo no manda una cuenta ni una foto que le quedaron de otro medio', () => {
    const r = armarCobro('c1', combinado({ ...efectivo, monto: '50', cuentaPropiaId: 'cp-mp', comprobanteUrl: FOTO }))
    if ('error' in r) throw new Error(r.error)
    expect(r.payload.lineas[1]).toEqual({ medioPagoId: 'm-ef', monto: 50 })
  })

  it('una línea de tarjeta (entra al acreditarse) no manda cuenta propia, sea la primera o una de las otras', () => {
    const tarjeta = { medioPagoId: 'm-tj', esCheque: false, requiereCaja: false, entraAlAcreditarse: true }
    const f: FormCobro = { ...combinado({ ...tarjeta, monto: '50', cuentaPropiaId: 'cp-mp' }), ...tarjeta }
    const r = armarCobro('c1', f)
    if ('error' in r) throw new Error(r.error)
    expect(r.payload.lineas).toEqual([{ medioPagoId: 'm-tj', monto: 100 }, { medioPagoId: 'm-tj', monto: 50 }])
  })

  it('la cuenta y la foto de una línea se guardan y se vuelven a abrir con ella', () => {
    const conPrimera = combinado({ ...transferencia, monto: '50' })
    const editada = aplicarBorrador(conPrimera, 1, { ...borradorDe(conPrimera, 1), cuentaPropiaId: 'cp-mp', comprobanteUrl: FOTO })
    expect(borradorDe(editada, 1)).toMatchObject({ cuentaPropiaId: 'cp-mp', comprobanteUrl: FOTO })
  })

  it('al quitar la primera línea, la siguiente pasa a primera con su cuenta y su comprobante', () => {
    const f = quitarLinea(combinado({ ...transferencia, monto: '50', cuentaPropiaId: 'cp-mp', comprobanteUrl: FOTO }), 0)
    expect(f).toMatchObject({ medioPagoId: 'm-tr', monto: '50', cuentaPropiaId: 'cp-mp', comprobanteUrl: FOTO, otrosMedios: [] })
  })

  it('un borrador viejo con una cuenta que ya no está la saca también de las otras líneas y avisa', () => {
    const { f, cambios } = revalidarCobro(combinado({ ...transferencia, monto: '50', cuentaPropiaId: 'cp-cerrada' }), {
      medios: new Set(['m-tr']),
      cuentas: new Set(['cp-galicia']),
    })
    expect(f.cuentaPropiaId).toBe('cp-galicia')
    expect(f.otrosMedios[0].cuentaPropiaId).toBeNull()
    expect(cambios).toEqual(['La cuenta donde iba a entrar ya no está disponible: elegila de nuevo.'])
  })
})
