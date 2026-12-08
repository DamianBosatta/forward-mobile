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
  // Lo último que ESTA instancia dejó guardado: una copia vieja de la pantalla no pisa con lo suyo lo que otra guardó después.
  const escrito = useRef<string | null>(restaurado === null ? null : JSON.stringify(restaurado))
  const escribir = useCallback((k: string, v: T) => { escrito.current = JSON.stringify(v); guardarBorrador(k, v) }, [])
  const ultimo = useRef({ valor, hayDatos, activo, clave })
  ultimo.current = { valor, hayDatos, activo, clave }
  const serializado = JSON.stringify(valor)
  // Tras `borrar()` (descartar o confirmar) el guardado al desmontar no lo devuelve; un cambio nuevo vuelve a guardar.
  const borrado = useRef(false)
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    if (!activo) return undefined
    borrado.current = false
    if (!hayDatos) { borrarBorrador(clave); return undefined }
    espera.current = setTimeout(() => escribir(clave, valor), esperaMs)
    return () => clearTimeout(espera.current)
    // `valor` entra por su serialización: un objeto nuevo igual al anterior no reinicia la espera.
  }, [serializado, hayDatos, activo, clave, esperaMs]) // eslint-disable-line react-hooks/exhaustive-deps

  // Al salir queda guardado lo último, sin esperar.
  useEffect(() => () => {
    const u = ultimo.current
    if (u.activo && u.hayDatos && !borrado.current && JSON.stringify(u.valor) !== escrito.current) escribir(u.clave, u.valor)
  },[escribir])

  const guardarAhora = useCallback(() => {
    const u = ultimo.current
    if (u.hayDatos && u.activo && JSON.stringify(u.valor) !== escrito.current) { borrado.current = false; escribir(u.clave, u.valor) }
  },[escribir])
  const borrar = useCallback(() => { borrado.current = true; escrito.current = null; clearTimeout(espera.current); borrarBorrador(ultimo.current.clave); setRetomado(false) }, [])

  return { restaurado, retomado, guardarAhora, borrar, olvidarAviso: () => setRetomado(false) }
}
