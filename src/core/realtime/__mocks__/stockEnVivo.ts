/** Mock del gestor de stock en vivo para las pantallas de compra: sin hub, sin conexión. Uso: jest.mock('@/core/realtime/stockEnVivo') */
module.exports = {
  ...jest.requireActual('@/core/realtime/stockEnVivo'),
  gestorStock: { suscribir: () => () => {}, reintentar: jest.fn(), enVivo: () => false },
}
