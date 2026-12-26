import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Linking, Platform } from 'react-native'
import { storage } from '@/core/utils/storage'
import { useFocusEffect } from 'expo-router/react-navigation'
import { aceptarPermisoGps, comenzarRegistroGps, pedirEncenderUbicacion, rechazarPermisoGps } from './registroGps'
import { permisoDeLaAppDenegado } from './permisosGps'

/** `denegadoEnEsteViaje`: the driver said no to the system request, which leaves this trip out for good (`omitir`). */
export type PermisoDenegado = 'denegado' | 'denegadoEnEsteViaje'

/**
 * El GPS visto desde la consola. `hojaDeRutaId` va solo si el viaje es del chofer logueado. Abrir un viaje en curso lo
 * retoma en silencio; se reintenta al abrir, al volver a la pantalla, al volver la app a primer plano y a pedido
 * (`reintentar`). Si el teléfono no deja registrar (`sinPermiso`) o tiene la ubicación apagada (`sinServicio`) queda `sinUbicacion` hasta que un intento registre.
 */
/** Marca por teléfono: el aviso de batería sale una sola vez, la acepte o no. */
export const CLAVE_AVISO_BATERIA = 'forward:gps:aviso-bateria-visto'

const yaSeAvisoDeLaBateria = (): boolean => {
  try { return storage.getString(CLAVE_AVISO_BATERIA) === '1' } catch { return false }
}
const marcarAvisoDeLaBateria = () => {
  try { storage.set(CLAVE_AVISO_BATERIA, '1') } catch { /* sin marca vuelve a salir: no rompe el viaje */ }
}

export function useRegistroGps(hojaDeRutaId: string | undefined, usuarioId: string | undefined, enCurso: boolean) {
  const [preguntar, setPreguntar] = useState(false)
  const [sinUbicacion, setSinUbicacion] = useState(false)
  const [permisoDenegado, setPermisoDenegado] = useState<PermisoDenegado | null>(null)
  const [avisoBateria, setAvisoBateria] = useState(false)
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
    // Android puede cortar la ubicación en segundo plano por ahorro de batería: se avisa una vez, cuando el viaje ya registra.
    if (r === 'registrando' && Platform.OS === 'android' && !yaSeAvisoDeLaBateria()) setAvisoBateria(true)
    if (r === 'registrando' || r === 'sinPermiso' || r === 'sinServicio') {
      // `sinPermiso` also covers a native failure: the permission itself says whether it was denied.
      const denegado = r === 'sinPermiso' && (await permisoDeLaAppDenegado())
      if (!vigente.current) return
      setSinUbicacion(r !== 'registrando')
      setPermisoDenegado(denegado ? 'denegado' : null)
    }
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
    const denegado = r === 'sinPermiso' && (await permisoDeLaAppDenegado())
    setSinUbicacion(r === 'sinPermiso' || r === 'sinServicio')
    setPermisoDenegado(denegado ? 'denegadoEnEsteViaje' : null)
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

  const descartarAvisoBateria = useCallback(() => {
    marcarAvisoDeLaBateria()
    setAvisoBateria(false)
  }, [])

  const abrirAjustesDeBateria = useCallback(() => {
    descartarAvisoBateria()
    void Linking.openSettings().catch(() => undefined)
  }, [descartarAvisoBateria])

  return { avisoBateria, abrirAjustesDeBateria, descartarAvisoBateria, preguntar, sinUbicacion, permisoDenegado, alIniciar: intentar, reintentar: intentar, reintentarConDialogo, aceptar, rechazar }
}
