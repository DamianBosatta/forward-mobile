/** Mock del gestor de stock en vivo para las pantallas de compra: sin hub, sin conexión. Uso: jest.mock('@/core/realtime/stockEnVivo', () => require('@/features/compras/__testing__/mockGestorStock').mockStockEnVivo()) */
export function mockStockEnVivo() {
  return {
    ...jest.requireActual('@/core/realtime/stockEnVivo'),
    gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false },
  }
}
