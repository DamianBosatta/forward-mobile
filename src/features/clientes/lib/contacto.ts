/** Enlaces de contacto de un cliente o un proveedor. */

export function urlLlamar(telefono: string): string {
  return `tel:${telefono.replace(/[^\d+]/g, '')}`
}

/** La dirección en el mapa: la misma búsqueda para las fichas, el menú de la fila y cada local. */
export function urlMapa(direccion: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`
}

/**
 * WhatsApp con el prefijo de país 54, igual que el detalle de venta (`ventas/[id]`): sin teléfono, null.
 * (Quien toque ese detalle puede pasarse a este helper: hoy tiene la cuenta inline.)
 */
export function urlWhatsApp(telefono?: string | null): string | null {
  const digitos = (telefono ?? '').replace(/\D/g, '')
  if (!digitos) return null
  return `https://wa.me/${digitos.startsWith('54') ? digitos : `54${digitos}`}`
}
