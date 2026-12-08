import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router/react-navigation'
import { aceptarPermisoGps, comenzarRegistroGps, pedirEncenderUbicacion, rechazarPermisoGps } from './registroGps'

/**
 * El GPS visto desde la consola. `hojaDeRutaId` va solo si el viaje es del chofer logueado. Abrir un viaje en curso lo
 * retoma en silencio; se reintenta al abrir, al volver a la pantalla, al volver la app a primer plano y a pedido
 * (`reintentar`). Si el teléfono no deja registrar (`sinPermiso`) o tiene la ubicación apagada (`sinServicio`) queda `sinUbicacion` hasta que un intento registre.
 */
export function useRegistroGps(hojaDeRutaId: string | undefined, usuarioId: string | undefined, enCurso: boolean) {
  const [preguntar, setPreguntar] = useState(false)
  const [sinUbicacion, setSinUbicacion] = useState(false)
  // Ya contestó: el refresco de la hoja tras iniciar no vuelve a abrir la pregunta con el pedido del sistema abierto.
  const contestada = useRef(false)
  // Todo intento rearma la tarea (stop + start) hasta que uno registre de verdad: un registro viejo tras reabrir la app
  // o una tarea arrancada con la ubicación apagada no se recuperan solos.
  const pendienteDeReinicio = useRef(true)
  const vigente = useRef(true)
  const activo = !!hojaDeRutaId && !!usuarioId && enCurso

  const intentar = useCallback(async () => {
    if (!hojaDeRutaId || !usuarioId || !enCurso) return
    const reiniciar = pendienteDeReinicio.current
    const r = await comenzarRegistroGps(hojaDeRutaId, usuarioId, { reiniciar })
    if (!vigente.current) return
    if (r === 'registrando') pendienteDeReinicio.current = false
    if (r === 'registrando' || r === 'sinPermiso' || r === 'sinServicio') setSinUbicacion(r !== 'registrando')
    if (r === 'preguntar' && !contestada.current) setPreguntar(true)
  }, [hojaDeRutaId, usuarioId, enCurso])

  useEffect(() => {
    vigente.current = true
    return () => { vigente.current = false }
  }, [])

  useEffect(() => {
    if (activo) void intentar()
  }, [activo, intentar])

  const primerFoco = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (primerFoco.current) {
        primerFoco.current = false
        return
      }
      if (activo) void intentar()
    }, [activo, intentar]),
  )

  useEffect(() => {
    if (!activo) return
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void intentar()
    })
    return () => sub.remove()
  }, [activo, intentar])

  const aceptar = useCallback(async () => {
    if (!hojaDeRutaId || !usuarioId) return
    contestada.current = true
    setPreguntar(false)
    const r = await aceptarPermisoGps(hojaDeRutaId, usuarioId)
    setSinUbicacion(r === 'sinPermiso' || r === 'sinServicio')
  }, [hojaDeRutaId, usuarioId])

  /** "Reintentar" del aviso: ofrece prender la ubicación (diálogo de Android) y vuelve a intentar. */
  const reintentarConDialogo = useCallback(async () => {
    await pedirEncenderUbicacion()
    await intentar()
  }, [intentar])

  const rechazar = useCallback(() => {
    if (!hojaDeRutaId || !usuarioId) return
    contestada.current = true
    setPreguntar(false)
    rechazarPermisoGps(hojaDeRutaId, usuarioId)
  }, [hojaDeRutaId, usuarioId])

  return { preguntar, sinUbicacion, alIniciar: intentar, reintentar: intentar, reintentarConDialogo, aceptar, rechazar }
}
