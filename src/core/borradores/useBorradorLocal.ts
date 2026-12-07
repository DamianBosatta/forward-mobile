import { useCallback, useEffect, useRef, useState } from 'react'
import { borrarBorrador, guardarBorrador, leerBorrador } from './almacen'

const ESPERA_MS = 400

interface Opciones {
  /** `false` cuando la operación ya se registró (o no corresponde guardar): no se guarda y se borra lo que había. */
  activo?: boolean
  esperaMs?: number
}

/**
 * El borrador local de una operación (cobro, pago, transferencia): lo guardado vuelve al abrir la pantalla
 * (`restaurado`, leído una vez), se guarda mientras se carga (con espera, y al desmontar) y se borra con
 * `descartar()`, con `borrar()` al confirmar, o cuando ya no hay datos. Si el sistema mata la app, lo último que se
 * tipeó ya está guardado: no hay aviso posible en ese momento.
 *
 * `clave` es la operación (`cobro:cliente:<id>`); el usuario y el vencimiento (24 h) los pone el almacén.
 */
export function useBorradorLocal<T>(clave: string, valor: T, hayDatos: boolean, { activo = true, esperaMs = ESPERA_MS }: Opciones = {}) {
  const [restaurado] = useState<T | null>(() => leerBorrador<T>(clave)?.valor ?? null)
  const [retomado, setRetomado] = useState(restaurado !== null)
  const ultimo = useRef({ valor, hayDatos, activo, clave })
  ultimo.current = { valor, hayDatos, activo, clave }
  const serializado = JSON.stringify(valor)
  // Tras `borrar()` (descartar o confirmar) el guardado al desmontar no lo devuelve; un cambio nuevo vuelve a guardar.
  const borrado = useRef(false)
  const espera = useRef<ReturnType<typeof setTimeout>>()

  useEffect(() => {
    if (!activo) return undefined
    borrado.current = false
    if (!hayDatos) { borrarBorrador(clave); return undefined }
    espera.current = setTimeout(() => guardarBorrador(clave, valor), esperaMs)
    return () => clearTimeout(espera.current)
    // `valor` entra por su serialización: un objeto nuevo igual al anterior no reinicia la espera.
  }, [serializado, hayDatos, activo, clave, esperaMs]) // eslint-disable-line react-hooks/exhaustive-deps

  // Al salir queda guardado lo último, sin esperar.
  useEffect(() => () => {
    const u = ultimo.current
    if (u.activo && u.hayDatos && !borrado.current) guardarBorrador(u.clave, u.valor)
  }, [])

  const guardarAhora = useCallback(() => {
    const u = ultimo.current
    if (u.hayDatos && u.activo) { borrado.current = false; guardarBorrador(u.clave, u.valor) }
  }, [])
  const borrar = useCallback(() => { borrado.current = true; clearTimeout(espera.current); borrarBorrador(ultimo.current.clave); setRetomado(false) }, [])

  return { restaurado, retomado, guardarAhora, borrar, olvidarAviso: () => setRetomado(false) }
}
