import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { gestorStock, type ConexionStockVivo, type GestorStock, type MensajeStock } from './stockEnVivo'

/** Sin conexión en vivo, lo que se ve se vuelve a pedir cada tanto (y al volver al primer plano). */
export const REFRESCO_SIN_CONEXION_MS = 30_000
/** Pedidos seguidos a 30 s sin que el hub conteste: de ahí en más la espera se duplica (MP-01), por ejemplo si el hub rechaza siempre (403). */
export const PEDIDOS_ANTES_DE_ESPACIAR = 4
/** Tope de la espera entre pedidos mientras el hub no contesta. */
export const REFRESCO_MAXIMO_MS = 5 * 60_000

/** Cuánto se espera antes del pedido número `pedidos + 1` sin conexión: 30 s al principio, después el doble cada vez hasta el tope. */
export function esperaSinConexion(pedidos: number): number {
  const duplicaciones = Math.max(0, pedidos - PEDIDOS_ANTES_DE_ESPACIAR + 1)
  return Math.min(REFRESCO_SIN_CONEXION_MS * 2 ** duplicaciones, REFRESCO_MAXIMO_MS)
}

interface Opciones {
  depositoIds: string[]
  /** Hay que volver a pedir el stock: al (re)conectar, o sin conexión cada 30 s (cada vez más espaciado si el hub no contesta) y al volver al primer plano. */
  alRefrescar: () => void
  alCambio?: (mensaje: MensajeStock) => void
  gestor?: GestorStock
}

/** Stock en vivo para una pantalla: se suscribe al hub y dice si hay conexión ("Stock en vivo" / "Sin conexión"). */
export function useStockEnVivo({ depositoIds, alRefrescar, alCambio, gestor = gestorStock }: Opciones): { enVivo: boolean; conexion: ConexionStockVivo } {
  const [enVivo, setEnVivo] = useState(false)
  // Lo que se muestra: "Conectando…" hasta que el gestor diga otra cosa (el booleano `enVivo` sigue igual).
  const [conexion, setConexion] = useState<ConexionStockVivo>('conectando')
  // Los callbacks cambian en cada render: se leen de acá para no reabrir la suscripción.
  const refrescar = useRef(alRefrescar)
  const cambio = useRef(alCambio)
  refrescar.current = alRefrescar
  cambio.current = alCambio
  const clave = [...new Set(depositoIds)].sort().join(',')

  useEffect(() => {
    setEnVivo(false)
    setConexion('conectando')
    return gestor.suscribir(clave ? clave.split(',') : [], {
      alConectar: () => refrescar.current(),
      alCambio: (m) => cambio.current?.(m),
      alEstado: setEnVivo,
      alConexion: setConexion,
    })
  }, [clave, gestor])

  useEffect(() => {
    if (enVivo) return
    let pedidos = 0
    let id: ReturnType<typeof setTimeout>
    const programar = () => {
      id = setTimeout(() => {
        pedidos += 1
        refrescar.current()
        gestor.reintentar()
        programar()
      }, esperaSinConexion(pedidos))
    }
    programar()
    const sub = AppState.addEventListener('change', (e) => {
      if (e !== 'active') return
      refrescar.current()
      // Quien vuelve a la app espera ver datos al día: el ritmo de 30 s arranca de nuevo.
      pedidos = 0
      clearTimeout(id)
      programar()
    })
    return () => { clearTimeout(id); sub.remove() }
  }, [enVivo, gestor])

  return { enVivo, conexion }
}
