/**
 * Raíz y fábricas de las claves de pagos y cobros. Viven en la capa base porque `invalidaciones.ts` las invalida y la
 * capa base no depende de las features (MA-01); la feature de pagos las re-exporta. `filtro` es el `FiltroDePagos`
 * de la feature (`proveedor` | `cliente` | `todos`); acá es solo parte de la clave.
 */
export const pagosKeys = {
  all: ['pagos'] as const,
  lista: (filtro: string, busqueda: string, rango?: { desde: string; hasta: string }) =>
    [...pagosKeys.all, 'lista', filtro, busqueda, rango ?? null] as const,
  detalle: (id: string) => [...pagosKeys.all, 'detalle', id] as const,
}
