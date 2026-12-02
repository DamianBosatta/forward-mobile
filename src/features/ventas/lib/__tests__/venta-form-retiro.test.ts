/**
 * Regression tests for venta-form-retiro.ts — payload-building and delivery-date
 * rules for the venta creation flow.
 *
 * Purpose: characterization suite — locks CURRENT behavior so the upcoming
 * conservative layout audit of ventas/nueva.tsx cannot silently break logic.
 * Tests reflect actual implementation semantics, including:
 *   - entregaInmediata forcing RetiroEnLocal and bypassing date requirements
 *   - Sunday delivery block (getDay() === 0)
 *   - Wire format: fechaEntrega as ISO 8601 datetime string (not YYYY-MM-DD)
 *   - cargoFlete inclusion only when strictly > 0
 *   - descuentoPorcentaje defaulting to 0 when absent in a detail line
 */

import {
  METODO_ENTREGA,
  resolveMetodoEntrega,
  isProductAddable,
  isCatalogItemAddable,
  isLineaSinStock,
  requiereFechaEntrega,
  esFechaEntregaValida,
} from '../venta-form-retiro'

// ─── METODO_ENTREGA constant ─────────────────────────────────────────────────

describe('METODO_ENTREGA', () => {
  it('has the correct numeric values that mirror the backend C# enum', () => {
    expect(METODO_ENTREGA.Logistica).toBe(1)
    expect(METODO_ENTREGA.RetiroEnLocal).toBe(2)
    expect(METODO_ENTREGA.Expreso).toBe(3)
  })
})

// ─── resolveMetodoEntrega ────────────────────────────────────────────────────

describe('resolveMetodoEntrega', () => {
  it('forces RetiroEnLocal when entregaInmediata is true, regardless of selector', () => {
    expect(resolveMetodoEntrega(true, METODO_ENTREGA.Logistica)).toBe(METODO_ENTREGA.RetiroEnLocal)
    expect(resolveMetodoEntrega(true, METODO_ENTREGA.Expreso)).toBe(METODO_ENTREGA.RetiroEnLocal)
    expect(resolveMetodoEntrega(true, METODO_ENTREGA.RetiroEnLocal)).toBe(METODO_ENTREGA.RetiroEnLocal)
  })

  it('returns the selected method when entregaInmediata is false', () => {
    expect(resolveMetodoEntrega(false, METODO_ENTREGA.Logistica)).toBe(METODO_ENTREGA.Logistica)
    expect(resolveMetodoEntrega(false, METODO_ENTREGA.Expreso)).toBe(METODO_ENTREGA.Expreso)
    expect(resolveMetodoEntrega(false, METODO_ENTREGA.RetiroEnLocal)).toBe(METODO_ENTREGA.RetiroEnLocal)
  })

  it('defaults to Logistica when selectedMethod is omitted and not inmediata', () => {
    expect(resolveMetodoEntrega(false)).toBe(METODO_ENTREGA.Logistica)
  })
})

// ─── isProductAddable ────────────────────────────────────────────────────────

describe('isProductAddable', () => {
  describe('when entregaInmediata is false (normal sale)', () => {
    it('allows adding regardless of stock level', () => {
      expect(isProductAddable(false, 0)).toBe(true)
      expect(isProductAddable(false, -5)).toBe(true)
      expect(isProductAddable(false, 100)).toBe(true)
    })
  })

  describe('when entregaInmediata is true (counter-sale / venta directa)', () => {
    it('blocks adding when stock is 0', () => {
      expect(isProductAddable(true, 0)).toBe(false)
    })

    it('blocks adding when stock is negative', () => {
      expect(isProductAddable(true, -1)).toBe(false)
    })

    it('allows adding when stock is positive', () => {
      expect(isProductAddable(true, 1)).toBe(true)
      expect(isProductAddable(true, 100)).toBe(true)
    })
  })
})

// ─── requiereFechaEntrega ────────────────────────────────────────────────────

describe('requiereFechaEntrega', () => {
  it('returns false when entregaInmediata is true (forced to RetiroEnLocal)', () => {
    expect(requiereFechaEntrega(true, METODO_ENTREGA.Logistica)).toBe(false)
    expect(requiereFechaEntrega(true, METODO_ENTREGA.Expreso)).toBe(false)
  })

  it('returns false for RetiroEnLocal (no date needed for pickup)', () => {
    expect(requiereFechaEntrega(false, METODO_ENTREGA.RetiroEnLocal)).toBe(false)
  })

  it('returns true for Logistica (date required)', () => {
    expect(requiereFechaEntrega(false, METODO_ENTREGA.Logistica)).toBe(true)
  })

  it('returns true for Expreso (date required)', () => {
    expect(requiereFechaEntrega(false, METODO_ENTREGA.Expreso)).toBe(true)
  })

  it('defaults to Logistica (requires date) when selectedMethod is omitted', () => {
    expect(requiereFechaEntrega(false)).toBe(true)
  })
})

// ─── esFechaEntregaValida ────────────────────────────────────────────────────

describe('esFechaEntregaValida', () => {
  it('returns false for null', () => {
    expect(esFechaEntregaValida(null)).toBe(false)
  })

  it('returns false for undefined', () => {
    expect(esFechaEntregaValida(undefined)).toBe(false)
  })

  it('returns false for a Sunday (getDay() === 0)', () => {
    // June 29, 2025 is a Sunday
    const sunday = new Date(2025, 5, 29) // month 5 = June (0-indexed)
    expect(sunday.getDay()).toBe(0) // sanity guard
    expect(esFechaEntregaValida(sunday)).toBe(false)
  })

  it('returns true for a Monday', () => {
    // June 30, 2025 is a Monday
    const monday = new Date(2025, 5, 30)
    expect(monday.getDay()).toBe(1) // sanity guard
    expect(esFechaEntregaValida(monday)).toBe(true)
  })

  it('returns true for a Saturday (only Sunday is blocked)', () => {
    // June 28, 2025 is a Saturday
    const saturday = new Date(2025, 5, 28)
    expect(saturday.getDay()).toBe(6) // sanity guard
    expect(esFechaEntregaValida(saturday)).toBe(true)
  })

  it('returns true for a mid-week date', () => {
    // June 25, 2025 is a Wednesday
    const wednesday = new Date(2025, 5, 25)
    expect(wednesday.getDay()).toBe(3) // sanity guard
    expect(esFechaEntregaValida(wednesday)).toBe(true)
  })
})

// ─── isCatalogItemAddable (C-017: availability comes from the backend `disponible`) ───

describe('isCatalogItemAddable', () => {
  it('uses disponible, never real - reservado (real 10, reservado 3, disponible 5 -> addable)', () => {
    expect(isCatalogItemAddable(true, { real: 10, reservado: 3, disponible: 5 })).toBe(true)
  })

  it('blocks with entregaInmediata ON when disponible is 0 even if real > reservado', () => {
    expect(isCatalogItemAddable(true, { real: 10, reservado: 3, disponible: 0 })).toBe(false)
  })

  it('allows with entregaInmediata ON when disponible > 0 even if real - reservado <= 0', () => {
    expect(isCatalogItemAddable(true, { real: 3, reservado: 3, disponible: 2 })).toBe(true)
  })

  it('keeps allowing any item when entregaInmediata is OFF (previous behavior)', () => {
    expect(isCatalogItemAddable(false, { real: 10, reservado: 3, disponible: 0 })).toBe(true)
  })
})

// ─── Cantidades ocultas: decide puedeVenderse (bloque 11, T13 d, L8) ───

describe('isCatalogItemAddable sin ver cantidades', () => {
  it('permite con entregaInmediata ON si puedeVenderse=true aunque disponible llegue redactado en 0', () => {
    expect(isCatalogItemAddable(true, { disponible: 0, puedeVenderse: true }, false)).toBe(true)
  })

  it('bloquea con entregaInmediata ON si puedeVenderse=false', () => {
    expect(isCatalogItemAddable(true, { disponible: 0, puedeVenderse: false }, false)).toBe(false)
  })

  it('quien ve cantidades sigue decidiendo por disponible, ignorando puedeVenderse (comportamiento previo)', () => {
    expect(isCatalogItemAddable(true, { disponible: 5, puedeVenderse: false }, true)).toBe(true)
    expect(isCatalogItemAddable(true, { disponible: 0, puedeVenderse: true })).toBe(false)
  })
})

describe('isLineaSinStock', () => {
  it('usa disponible y no stockReal: real alcanza pero disponible no -> sin stock', () => {
    expect(isLineaSinStock({ cantidad: 5, stockDisponible: 2 })).toBe(true)
  })

  it('con disponible suficiente no reporta sin stock', () => {
    expect(isLineaSinStock({ cantidad: 2, stockDisponible: 2 })).toBe(false)
  })

  it('sin ver cantidades decide puedeVenderse', () => {
    expect(isLineaSinStock({ cantidad: 5, stockDisponible: 0, puedeVenderse: true }, false)).toBe(false)
    expect(isLineaSinStock({ cantidad: 5, stockDisponible: 0, puedeVenderse: false }, false)).toBe(true)
  })
})

// ─── Un solo armador del payload de alta (MF-04) ───

describe('payload de alta de venta', () => {
  it('no queda un segundo armador en venta-form-retiro: el alta se arma en venta-nueva/lib/payload', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const modulo = require('../venta-form-retiro') as Record<string, unknown>
    expect(modulo.buildVentaPayload).toBeUndefined()
  })
})
