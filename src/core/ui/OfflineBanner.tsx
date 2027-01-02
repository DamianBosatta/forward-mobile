import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { View } from 'react-native'
import { usePathname } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useSenalDebil } from '@/core/network/senalDebil'
import { vigilarSenal } from '@/core/network/vigiaDeSenal'
import { esRutaDe, useEnviosEnEspera } from '@/core/offline/colasEnDisco'
import { useNetworkStatus } from '@/core/utils/useNetworkStatus'
import { reintentarLecturas } from '@/libs/api-client/invalidaciones'
import { AccionesEnEsperaContext, AvisoSenalDebilContext, AvisoSinConexionContext } from './fw/TopBar'

/** Lo que se espera al volver la señal antes de pedir de nuevo: lo que ya venía en camino llega solo. */
const ASENTAR_MS = 1_000

/**
 * Pantallas que trabajan sin señal (encolan y mandan solo al volver) y muestran su propio aviso:
 * la consola del chofer y la venta nueva. Ahí el aviso global de "modo lectura" sería falso.
 */
const RUTAS_CON_AVISO_PROPIO = ['/logistica/consola', '/ventas/nueva']

export function ocultaAvisoGlobalSinConexion(pathname: string | null | undefined): boolean {
  return RUTAS_CON_AVISO_PROPIO.some((r) => esRutaDe(pathname, r))
}

/**
 * Aviso global sin conexión (propuesta de Inicio, frame 10): decide una sola vez para toda la app si
 * se muestra, y cada barra superior (TopBar) lo pinta debajo de ella, sobre el fondo de la pantalla.
 * Va en el flujo, no flotando, y solo donde la pantalla es de lectura.
 *
 * No toca el margen del sistema: la barra ya lo pone y los modales de pantalla completa (otra ventana)
 * lo necesitan entero para que su barra no quede bajo la hora. El árbol es siempre el mismo (con o
 * sin aviso) para que perder la señal no vuelva a montar la navegación.
 *
 * La señal débil (hay red, pero nada contesta) se vigila desde acá y va en el mismo lugar, en todas las rutas: los avisos
 * propios de la consola y la venta nueva solo cubren estar sin red, y que se ve lo último guardado ahí también es cierto.
 */
export function OfflineBanner({ children }: { children?: React.ReactNode }) {
  const { isConnected } = useNetworkStatus()
  const pathname = usePathname()
  const visible = !isConnected && !ocultaAvisoGlobalSinConexion(pathname)
  const reintentar = useSenalDebilConReintento(!!isConnected)
  // S10: solo lo que está en una cola del disco; se avisa en toda pantalla, no solo en las de lectura. Con buena señal está saliendo.
  const guardadas = useEnviosEnEspera(useAuthStore((s) => s.user?.id), pathname)
  const enEspera = !isConnected || reintentar ? guardadas : 0

  return (
    <AvisoSinConexionContext.Provider value={visible}>
      <AvisoSenalDebilContext.Provider value={reintentar}>
        <AccionesEnEsperaContext.Provider value={enEspera}>
          <View style={{ flex: 1 }}>{children}</View>
        </AccionesEnEsperaContext.Provider>
      </AvisoSenalDebilContext.Provider>
    </AvisoSinConexionContext.Provider>
  )
}

/** Vigila la señal; débil y con red, devuelve qué hace Reintentar. Al volver, pide una vez lo que quedó sin respuesta. */
function useSenalDebilConReintento(hayRed: boolean): (() => void) | null {
  const qc = useQueryClient()
  const debil = useSenalDebil() && hayRed
  const venimosDeDebil = useRef(false)
  const reintentar = useCallback(() => reintentarLecturas(qc), [qc])

  // De layout: corre antes que los efectos de las pantallas de adentro, y así se miran también las lecturas con las que abre la app.
  useLayoutEffect(() => vigilarSenal(), [])
  useEffect(() => {
    // Sin red no hay nada que pedir: al volver, React Query reanuda solo lo que quedó en pausa.
    const volvio = hayRed && !debil && venimosDeDebil.current
    venimosDeDebil.current = debil
    if (!volvio) return
    const t = setTimeout(reintentar, ASENTAR_MS)
    return () => clearTimeout(t)
  }, [debil, hayRed, reintentar])

  return debil ? reintentar : null
}
