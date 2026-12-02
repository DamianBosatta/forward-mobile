/**
 * Pure logic helpers for the venta form — retiro-en-local / entregaInmediata support.
 *
 * Mirrors the web equivalent (forward-frontend/apps/web/src/features/ventas/lib/venta-form-retiro.ts)
 * so mobile and web UX behavior stay in sync.
 *
 * UX decision (design D8):
 *   - Default delivery method = Logística (1). Mobile already has a 3-way selector.
 *   - When entregaInmediata toggle is ON → MetodoEntrega is forced to RetiroEnLocal (2)
 *     and the method selector is disabled. This models a counter-sale ("mostrador").
 *   - When toggle is OFF → the user selects from the 3 available methods freely.
 *   - Out-of-stock guard: when toggle is ON, products with stockDisponible <= 0 cannot
 *     be added to the cart (UX enforcement; backend enforces the hard block per D4).
 *
 * Wire-format note (design D5):
 *   Mobile sends fechaEntrega as an ISO 8601 datetime string (Date.toISOString()),
 *   NOT web's YYYY-MM-DD date string. esFechaEntregaValida accepts a Date object
 *   directly (not a string) to match how the DateTimePicker produces values.
 *
 * All functions are framework-agnostic — safe to use in React Native, tests,
 * or any other context without side effects.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

/** Numeric enum values for MetodoEntrega — mirrors the backend C# enum. */
export const METODO_ENTREGA = {
  Logistica: 1,
  RetiroEnLocal: 2,
  Expreso: 3,
} as const

export type MetodoEntregaValue = (typeof METODO_ENTREGA)[keyof typeof METODO_ENTREGA]

// ─────────────────────────────────────────────────────────────────────────────
// resolveMetodoEntrega
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the effective MetodoEntrega value for the create-venta payload.
 *
 * When entregaInmediata is true (counter-sale / "venta directa"), the method is
 * always forced to RetiroEnLocal regardless of what the selector shows. The
 * backend also enforces this (D1b), but we replicate it here for a consistent
 * UX (selector is disabled while toggle is ON).
 *
 * When entregaInmediata is false, the user's selected method is returned as-is.
 */
export function resolveMetodoEntrega(
  entregaInmediata: boolean,
  selectedMethod: MetodoEntregaValue = METODO_ENTREGA.Logistica,
): MetodoEntregaValue {
  return entregaInmediata ? METODO_ENTREGA.RetiroEnLocal : selectedMethod
}

// ─────────────────────────────────────────────────────────────────────────────
// isProductAddable
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns whether a product can be added to the cart in the current sale mode.
 *
 * When entregaInmediata is true: products with stockDisponible <= 0 cannot be
 * added (UX enforcement of the backend hard-block — spec S3, D4, D8).
 * When entregaInmediata is false: any product can be added regardless of stock
 * (normal path: server may create a PendienteAutorizacion sale without stock).
 *
 * @param entregaInmediata - whether the "venta directa" counter-sale toggle is active
 * @param stockDisponible  - available stock, as computed by the backend (`disponible`)
 */
export function isProductAddable(entregaInmediata: boolean, stockDisponible: number): boolean {
  if (entregaInmediata) {
    return stockDisponible > 0
  }
  return true
}

/**
 * Same rule for a catalog row. Availability is the backend `disponible` (C-017):
 * clients never subtract `reservado` from `real` themselves.
 *
 * Users without CAP_VER_CANTIDADES_STOCK receive `disponible` redacted to 0, so for them
 * (`veCantidades = false`) the decision is the backend yes/no `puedeVenderse` (L8); no quantity is shown.
 */
export function isCatalogItemAddable<T extends { disponible?: number | null; puedeVenderse?: boolean | null }>(
  entregaInmediata: boolean,
  item: T,
  veCantidades = true,
): boolean {
  if (!veCantidades) return isProductAddable(entregaInmediata, item.puedeVenderse ? 1 : 0)
  return isProductAddable(entregaInmediata, item.disponible ?? 0)
}

/**
 * Whether a cart line asks for more than can be sold. Uses the backend `disponible`
 * (never raw `real`); when quantities are redacted, the backend `puedeVenderse`.
 */
export function isLineaSinStock(
  linea: { cantidad: number; stockDisponible: number; puedeVenderse?: boolean | null },
  veCantidades = true,
): boolean {
  if (!veCantidades) return !linea.puedeVenderse
  return linea.cantidad > linea.stockDisponible
}

// ─────────────────────────────────────────────────────────────────────────────
// requiereFechaEntrega
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns true iff the effective delivery method requires a delivery date.
 *
 * The backend validator enforces: `FechaEntrega NotEmpty When MetodoEntrega != RetiroEnLocal`.
 * We mirror that rule on the client to show/validate the date field before submit.
 *
 * When entregaInmediata is ON, resolveMetodoEntrega forces RetiroEnLocal, so the
 * result is always false (backend sets fecha = now for immediate sales itself).
 *
 * @param entregaInmediata - toggle state from local component state
 * @param selectedMethod   - method chosen in the selector
 */
export function requiereFechaEntrega(
  entregaInmediata: boolean,
  selectedMethod: MetodoEntregaValue = METODO_ENTREGA.Logistica,
): boolean {
  const effective = resolveMetodoEntrega(entregaInmediata, selectedMethod)
  return effective !== METODO_ENTREGA.RetiroEnLocal
}

// ─────────────────────────────────────────────────────────────────────────────
// esFechaEntregaValida
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns true iff the given Date is a valid non-Sunday calendar date.
 *
 * Mirrors the backend constraint: `No se permiten entregas los domingos`.
 *
 * Mobile wire-format note: unlike the web variant (which takes a YYYY-MM-DD string
 * from an <input type="date">), mobile receives a Date object from DateTimePicker.
 * We call getDay() directly on the Date — no string parsing needed — which avoids
 * any UTC vs. local-time ambiguity because the DateTimePicker already constructs
 * the Date in local time.
 *
 * @param fecha - the Date selected by the DateTimePicker, or null/undefined if none selected
 */
export function esFechaEntregaValida(fecha: Date | null | undefined): boolean {
  if (!fecha) return false
  // getDay() === 0 is Sunday.
  return fecha.getDay() !== 0
}
