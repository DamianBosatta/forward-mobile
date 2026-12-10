import { useState } from 'react'

/**
 * El dato con el que se pinta una operación que ya salió (un cobro registrado, una venta que se está decidiendo). Con
 * `conservar` sigue a la vista lo último que se leyó aunque después el servidor lo rechace (403 o 404: `crearQueryClient`
 * tira ese dato): taparlo con un error haría creer que la operación falló, y repetirla. Sin `conservar`, lo rechazado no
 * se usa. Es para una sola entidad: si cambia el id, el componente se monta de nuevo.
 */
export function useUltimoLeido<T>(leido: T | undefined, conservar: boolean): T | undefined {
  const [ultimo, setUltimo] = useState(leido)
  if (leido !== undefined && leido !== ultimo) setUltimo(() => leido)
  return leido ?? (conservar ? ultimo : undefined)
}
