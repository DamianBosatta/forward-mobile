import { crearIntento } from '@/core/utils/idempotencia'

/**
 * La clave de idempotencia de cada venta, en el teléfono (S8): se guarda antes de mandar el pedido y se suelta recién
 * cuando el servidor contestó que la venta existe, cuando pasa a la cola sin señal (que la guarda con la venta) o cuando
 * se descarta el borrador. Así, si se perdió la respuesta y la app se cerró, al volver y confirmar se repite la clave y el
 * servidor devuelve la venta ya grabada.
 *
 * La clave es de la venta y no de lo que lleva cargado: editarla después de un corte no la cambia. Por eso se busca por
 * quién es la venta: su borrador del servidor o, mientras no existe, el número del carrito guardado en el teléfono.
 *
 * Dura 7 días y no las 24 h de las demás: un borrador se puede retomar más tarde que eso.
 *
 * Cerrar sesión no la borra (`core/auth/lib/cerrarSesion.ts`): la lista es por usuario, y si se fuera, quien vuelve a
 * entrar y confirma el mismo borrador grabaría la venta dos veces.
 */
const intento = crearIntento('venta-nueva', 7 * 24 * 60 * 60_000)

/** En minúsculas: el servidor puede mandar el Guid con otras mayúsculas. */
export const ventaDelBorrador = (ventaId: string) => `borrador:${ventaId.toLowerCase()}`
export const ventaDelCarrito = (carritoId: string) => `carrito:${carritoId}`

/** La clave de esa venta; la primera vez se crea y queda guardada antes de devolverla. */
export const claveDeVenta = (venta: string): string => intento.paraCuerpo(venta)
/**
 * Quedó una clave de esa venta en el teléfono: se tocó Confirmar y nunca se supo que haya quedado grabada (ni se descartó).
 * Solo mira, no la crea.
 */
export const tieneClaveDeVenta = (venta: string): boolean => intento.tiene(venta)
/** La misma venta pasó a llamarse de otra forma (nació su borrador, o nació otro en lugar del descartado). */
export const moverClaveDeVenta = (de: string, a: string): void => intento.mover(de, a)
/** La venta quedó grabada o en la cola: su clave no se usa más, se llame como se llame ahora. */
export const soltarClaveDeVenta = (clave: string): void => intento.olvidar(clave)
/** El vendedor descartó esa venta. */
export const descartarClaveDeVenta = (venta: string): void => intento.terminar(venta)
