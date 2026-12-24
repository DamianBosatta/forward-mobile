import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import * as Notifications from 'expo-notifications'
import { ConfirmModal } from '@/core/ui/ConfirmModal'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useOfertaDeHuella } from '@/features/auth/store/ofertaDeHuella.store'
import { atenderAvisoDeLlegada, esAvisoDeLlegada } from '@/features/logistica/llegada/avisoDeLlegada'
import { esChofer } from '@/src/components/layout/menuModules'
import { useMarcarAvisosLeidos } from '@/libs/api-client/notificaciones'
import { rutaAlTocarAviso } from './bandeja'
import { explicacionDePushVista, marcarExplicacionDePushVista } from './explicacionVista'
import { bajaDePushAlCerrarSesion, leerDatosPush, permisoDePush, registrarPush } from './push'
import { invalidarNotificaciones } from '@/libs/api-client/invalidaciones'

/** La bandeja: adonde lleva un push sin pantalla propia en mobile (o sin datos del servidor). */
export const RUTA_BANDEJA = '/avisos'

/**
 * Montado una vez en la raíz. Registra el celular para push al iniciar sesión (y al abrir la app
 * con sesión); si todavía no hay permiso, antes de pedirlo muestra una tarjeta que dice para qué son los avisos
 * (SEG-15; sale una sola vez por teléfono: al cerrarla, con cualquier botón, no vuelve), intenta la baja al cerrarla, muestra los push que llegan con la app abierta
 * (refrescando el badge) y, al tocar uno, hace lo mismo que tocar el aviso en la bandeja: lo marca
 * leído y lleva a la pantalla de su acción, o a la bandeja si mobile no la tiene. El aviso de llegada a una parada
 * va al viaje del chofer.
 */
export function PushDeAvisos() {
  const autenticado = useAuthStore((s) => s.isAuthenticated && !!s.accessToken)
  const router = useRouter()
  const qc = useQueryClient()
  const { mutate: marcarLeidos } = useMarcarAvisosLeidos()
  const atendidos = useRef(new Set<string>())

  const [explicar, setExplicar] = useState(false)
  // La oferta de huella sale al mismo tiempo, después del primer login: la tarjeta espera a que se conteste.
  const ofertaDeHuella = useOfertaDeHuella((s) => s.pendiente !== null)

  useEffect(() => {
    if (!autenticado) {
      setExplicar(false)
      return
    }
    let vigente = true
    void permisoDePush().then((permiso) => {
      if (!vigente) return
      if (permiso === 'concedido') void registrarPush()
      else if (permiso === 'preguntable' && !explicacionDePushVista()) setExplicar(true)
    })
    return () => { vigente = false }
  }, [autenticado])

  const activar = () => {
    marcarExplicacionDePushVista()
    setExplicar(false)
    void registrarPush()
  }
  const posponer = () => {
    marcarExplicacionDePushVista()
    setExplicar(false)
  }

  useEffect(() => bajaDePushAlCerrarSesion(), [])

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    })
    const sub = Notifications.addNotificationReceivedListener(() => {
      void invalidarNotificaciones(qc)
    })
    return () => sub.remove()
  }, [qc])

  const abrir = useCallback((respuesta: Notifications.NotificationResponse) => {
    // "¿Llegaste a…?" lo arma este teléfono: no está en la bandeja y tiene sus propios botones.
    if (esAvisoDeLlegada(respuesta)) {
      const { canDo, hasCapability } = useAuthStore.getState()
      if (atenderAvisoDeLlegada(respuesta)) router.navigate(esChofer(canDo, hasCapability) ? '/(tabs)' : '/(tabs)/logistica/consola')
      return
    }
    // El push que abrió la app llega por getLastNotificationResponseAsync y a veces también por el
    // listener: se atiende una sola vez.
    const id = respuesta.notification.request.identifier
    if (atendidos.current.has(id)) return
    atendidos.current.add(id)

    const datos = leerDatosPush(respuesta.notification.request.content.data)
    if (datos) marcarLeidos([datos.notificacionId])
    router.push((rutaAlTocarAviso(datos?.accion) ?? RUTA_BANDEJA) as never)
  }, [marcarLeidos, router])

  useEffect(() => {
    // Sin sesión no hay adónde llevar: el push se ignora (la bandeja lo muestra al volver a entrar).
    if (!autenticado) return
    const sub = Notifications.addNotificationResponseReceivedListener(abrir)
    void Notifications.getLastNotificationResponseAsync().then((ultima) => {
      if (!ultima) return
      abrir(ultima)
      void Notifications.clearLastNotificationResponseAsync()
    }).catch(() => {})
    return () => sub.remove()
  }, [autenticado, abrir])

  return (
    <ConfirmModal
      visible={autenticado && explicar && !ofertaDeHuella}
      variant="primary"
      title="Te avisamos cuando autoricen tus ventas"
      message="Te llega a este equipo lo mismo que ves en Avisos. Lo podés cambiar después en los ajustes del equipo."
      confirmLabel="Activar avisos"
      cancelLabel="Ahora no"
      onConfirm={activar}
      onCancel={posponer}
    />
  )
}
