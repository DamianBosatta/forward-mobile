/**
 * S3-T1 — RED tests for retiro-en-local form logic (mobile).
 *
 * Mirrors the web equivalent (venta-form-retiro.test.ts) but targets the
 * mobile pure-logic lib extracted from nueva.tsx.
 *
 * Logic extracted to: src/features/ventas/lib/venta-form-retiro.ts
 * (mirrors the web lib in forward-frontend/apps/web/src/features/ventas/lib/)
 *
 * NOTE ON COMPONENT TESTS:
 *   nueva.tsx is a 2000-line RN screen that depends on:
 *   - expo-router (navigation), @tanstack/react-query, expo-image,
 *     zustand stores, and numerous native modules not shimmable in jest-expo.
 *   Rendering it in jest causes import resolution failures for native bridged
 *   modules (DateTimePicker, etc.). This is an established limitation in
 *   jest-expo for complex screen components. The accepted approach (consistent
 *   with the rest of this codebase's ventas tests) is to extract pure logic
 *   to a framework-agnostic lib and test THAT instead.
 *   The component integration is verified manually / via E2E.
 */

import {
  METODO_ENTREGA,
  resolveMetodoEntrega,
  isProductAddable,
  requiereFechaEntrega,
  esFechaEntregaValida,
} from '../lib/venta-form-retiro'

// ─────────────────────────────────────────────────────────────────────────────
// METODO_ENTREGA constants
// ─────────────────────────────────────────────────────────────────────────────

describe('METODO_ENTREGA constants', () => {
  it('Logistica equals 1', () => {
    expect(METODO_ENTREGA.Logistica).toBe(1)
  })

  it('RetiroEnLocal equals 2', () => {
    expect(METODO_ENTREGA.RetiroEnLocal).toBe(2)
  })

  it('Expreso equals 3', () => {
    expect(METODO_ENTREGA.Expreso).toBe(3)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// resolveMetodoEntrega
// ─────────────────────────────────────────────────────────────────────────────

describe('resolveMetodoEntrega', () => {
  it('forces RetiroEnLocal (2) when entregaInmediata is true, regardless of selected method', () => {
    expect(resolveMetodoEntrega(true, METODO_ENTREGA.Logistica)).toBe(METODO_ENTREGA.RetiroEnLocal)
    expect(resolveMetodoEntrega(true, METODO_ENTREGA.Expreso)).toBe(METODO_ENTREGA.RetiroEnLocal)
    expect(resolveMetodoEntrega(true, METODO_ENTREGA.RetiroEnLocal)).toBe(METODO_ENTREGA.RetiroEnLocal)
  })

  it('passes through the selected method when entregaInmediata is false', () => {
    expect(resolveMetodoEntrega(false, METODO_ENTREGA.Logistica)).toBe(METODO_ENTREGA.Logistica)
    expect(resolveMetodoEntrega(false, METODO_ENTREGA.Expreso)).toBe(METODO_ENTREGA.Expreso)
    expect(resolveMetodoEntrega(false, METODO_ENTREGA.RetiroEnLocal)).toBe(METODO_ENTREGA.RetiroEnLocal)
  })

  it('defaults to Logistica (1) when no method is provided and entregaInmediata is false', () => {
    expect(resolveMetodoEntrega(false)).toBe(METODO_ENTREGA.Logistica)
  })

  it('defaults to RetiroEnLocal (2) when no method is provided and entregaInmediata is true', () => {
    expect(resolveMetodoEntrega(true)).toBe(METODO_ENTREGA.RetiroEnLocal)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// isProductAddable
// ─────────────────────────────────────────────────────────────────────────────

describe('isProductAddable', () => {
  describe('when entregaInmediata is ON (venta directa mode)', () => {
    it('returns false for stockDisponible = 0 (hard block — no stock)', () => {
      expect(isProductAddable(true, 0)).toBe(false)
    })

    it('returns false for stockDisponible < 0 (negative stock)', () => {
      expect(isProductAddable(true, -5)).toBe(false)
    })

    it('returns true for stockDisponible = 1 (minimum positive)', () => {
      expect(isProductAddable(true, 1)).toBe(true)
    })

    it('returns true for stockDisponible > 1', () => {
      expect(isProductAddable(true, 100)).toBe(true)
    })
  })

  describe('when entregaInmediata is OFF (normal mode)', () => {
    it('returns true regardless of zero stock', () => {
      expect(isProductAddable(false, 0)).toBe(true)
    })

    it('returns true for negative stock (normal path allows sin-stock sales)', () => {
      expect(isProductAddable(false, -5)).toBe(true)
    })

    it('returns true for positive stock', () => {
      expect(isProductAddable(false, 50)).toBe(true)
    })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// requiereFechaEntrega
// ─────────────────────────────────────────────────────────────────────────────

describe('requiereFechaEntrega', () => {
  it('returns true for Logistica (1) when entregaInmediata is OFF', () => {
    expect(requiereFechaEntrega(false, METODO_ENTREGA.Logistica)).toBe(true)
  })

  it('returns true for Expreso (3) when entregaInmediata is OFF', () => {
    expect(requiereFechaEntrega(false, METODO_ENTREGA.Expreso)).toBe(true)
  })

  it('returns false for RetiroEnLocal (2) when entregaInmediata is OFF', () => {
    expect(requiereFechaEntrega(false, METODO_ENTREGA.RetiroEnLocal)).toBe(false)
  })

  it('returns false for any method when entregaInmediata is ON (forces RetiroEnLocal)', () => {
    expect(requiereFechaEntrega(true, METODO_ENTREGA.Logistica)).toBe(false)
    expect(requiereFechaEntrega(true, METODO_ENTREGA.Expreso)).toBe(false)
    expect(requiereFechaEntrega(true, METODO_ENTREGA.RetiroEnLocal)).toBe(false)
  })

  it('defaults to Logistica (requires date) when no method provided and entregaInmediata is OFF', () => {
    expect(requiereFechaEntrega(false)).toBe(true)
  })

  it('defaults to RetiroEnLocal (no date) when no method provided and entregaInmediata is ON', () => {
    expect(requiereFechaEntrega(true)).toBe(false)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// esFechaEntregaValida
// ─────────────────────────────────────────────────────────────────────────────

describe('esFechaEntregaValida', () => {
  it('returns false for null', () => {
    expect(esFechaEntregaValida(null)).toBe(false)
  })

  it('returns false for undefined', () => {
    expect(esFechaEntregaValida(undefined)).toBe(false)
  })

  it('returns false for a Sunday (getDay() === 0)', () => {
    // 2025-06-01 is a Sunday
    const sunday = new Date(2025, 5, 1) // month is 0-indexed
    expect(sunday.getDay()).toBe(0)
    expect(esFechaEntregaValida(sunday)).toBe(false)
  })

  it('returns true for a Monday (getDay() === 1)', () => {
    const monday = new Date(2025, 5, 2)
    expect(monday.getDay()).toBe(1)
    expect(esFechaEntregaValida(monday)).toBe(true)
  })

  it('returns true for Tuesday through Saturday (getDay() 2–6)', () => {
    // 2025-06-03 Tuesday through 2025-06-07 Saturday
    for (let day = 2; day <= 6; day++) {
      const date = new Date(2025, 5, 1 + day) // June 2025: 1=Sun, 2=Mon, 3=Tue...
      expect(esFechaEntregaValida(date)).toBe(true)
    }
  })

  it('returns false for another Sunday in a different month', () => {
    // 2025-01-05 is a Sunday
    const sunday = new Date(2025, 0, 5)
    expect(sunday.getDay()).toBe(0)
    expect(esFechaEntregaValida(sunday)).toBe(false)
  })
})
