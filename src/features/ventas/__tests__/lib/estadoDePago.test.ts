/**
 * Audit 10, MF-01: estado de pago in the sale detail. Same rule as the web `resolvePagoBadge`
 * (`apps/web/src/features/ventas/core/domain/pago-estado.ts`): the server sends a closed set
 * ('Pagada' | 'Saldada' | 'Parcial' | 'Pendiente' | 'Historica'); 'Historica' also fires for a sale that
 * has not been delivered yet (payment tracking not applicable), so it only shows once delivered.
 */
import { etiquetaDeEstadoPago, textoDeFactura } from '../../lib/estadoDePago'

describe('etiquetaDeEstadoPago', () => {
  it.each(['Pagada', 'Saldada', 'Parcial', 'Pendiente'])('shows %s as the server sends it, delivered or not', (estado) => {
    expect(etiquetaDeEstadoPago(estado, true)).toBe(estado)
    expect(etiquetaDeEstadoPago(estado, false)).toBe(estado)
  })

  it('Historica on a delivered sale is the genuine pre-cutover case: "Histórico"', () => {
    expect(etiquetaDeEstadoPago('Historica', true)).toBe('Histórico')
  })

  it('Historica on a sale not delivered yet means "not applicable": nothing to show', () => {
    expect(etiquetaDeEstadoPago('Historica', false)).toBeNull()
  })

  it('an unknown or missing value shows nothing instead of inventing a state', () => {
    expect(etiquetaDeEstadoPago('Otra', true)).toBeNull()
    expect(etiquetaDeEstadoPago(undefined, true)).toBeNull()
    expect(etiquetaDeEstadoPago(null, true)).toBeNull()
  })
})

describe('textoDeFactura', () => {
  it('shows the number and the state of the current invoice as the server sends them', () => {
    expect(textoDeFactura({ id: 'f1', estado: 'Registrada', numero: '0001-00001234' })).toBe('0001-00001234 · Registrada')
  })

  it('an invoice without number yet shows only its state', () => {
    expect(textoDeFactura({ id: 'f1', estado: 'Pendiente', numero: null })).toBe('Pendiente')
  })

  it('no current invoice: nothing', () => {
    expect(textoDeFactura(undefined)).toBeNull()
    expect(textoDeFactura(null)).toBeNull()
  })
})
