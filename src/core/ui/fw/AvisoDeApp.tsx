import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, View, type AlertButton } from 'react-native'
import { registrarAnfitrionDeAvisos, type ArgumentosDeAviso } from '@/core/avisos/avisar'
import { logger } from '@/core/utils/logger'
import { space } from '@/libs/theme'
import { ConfirmModal } from '../ConfirmModal'
import { Button, type ButtonVariant } from './Button'

interface Aviso { id: number; args: ArgumentosDeAviso }

/** Entre un aviso y el siguiente la ventana se va: un doble toque no cae en un botón del que viene. */
const PAUSA_ENTRE_AVISOS = 300

/** Apilados a lo ancho: el destructivo arriba, después el principal y cancelar abajo (maqueta 06). */
const ORDEN = ['destructive', 'default', 'cancel'] as const
const VARIANTE: Record<(typeof ORDEN)[number], ButtonVariant> = { destructive: 'peligroFuerte', default: 'primario', cancel: 'secundario' }

const botonesDe = ([, , botones]: ArgumentosDeAviso): AlertButton[] => (botones?.length ? botones : [{ text: 'OK' }])

/** Lo que se lee en la ventana: dos pedidos con el mismo texto son un solo aviso. */
const textoDe = (args: ArgumentosDeAviso) => JSON.stringify([args[0] ?? '', args[1] ?? '', botonesDe(args).map((b) => b.text ?? 'OK')])

/** Lo que haga un botón no puede trabar la ventana ni la cola; si falla, queda registrado. */
function correr(hacer?: AlertButton['onPress']) {
  const registrar = (e: unknown) => logger.error(e)
  try {
    void Promise.resolve((hacer as (() => unknown) | undefined)?.()).catch(registrar)
  } catch (e) {
    registrar(e)
  }
}

/**
 * La ventana de los avisos de `avisar()`. Se monta una sola vez en `app/_layout.tsx`, fuera del navegador, así el aviso
 * sigue aunque cambie la pantalla. Los que llegan con uno abierto esperan y salen en orden. Si llega uno igual a otro sin
 * cerrar, manda el último, como en el aviso del sistema de Android: sus botones y opciones toman el lugar del anterior en
 * la cola, y el anterior termina como un cierre sin elegir (corre su `onDismiss`, ninguno de sus botones).
 */
export function AvisoDeAppHost() {
  const [cola, setCola] = useState<Aviso[]>([])
  const [enPausa, setEnPausa] = useState(false)
  const ultimoId = useRef(0)
  /** Los sin cerrar, al día en el momento: dos pedidos seguidos llegan antes de que `cola` se actualice. */
  const pendientes = useRef<Aviso[]>([])

  useEffect(() => registrarAnfitrionDeAvisos((...args) => {
    const texto = textoDe(args)
    const anterior = pendientes.current.find((a) => textoDe(a.args) === texto)
    if (anterior) {
      // Mismo `id`: la ventana, si es la que está a la vista, no se vuelve a montar.
      const reemplazar = (lista: Aviso[]) => lista.map((a) => (a.id === anterior.id ? { ...a, args } : a))
      pendientes.current = reemplazar(pendientes.current)
      setCola(reemplazar)
      return correr(anterior.args[3]?.onDismiss)
    }
    ultimoId.current += 1
    const aviso = { id: ultimoId.current, args }
    pendientes.current = [...pendientes.current, aviso]
    setCola((c) => [...c, aviso])
  }), [])

  useEffect(() => {
    if (!enPausa) return
    const espera = setTimeout(() => setEnPausa(false), PAUSA_ENTRE_AVISOS)
    return () => clearTimeout(espera)
  }, [enPausa])

  const aviso = enPausa ? undefined : cola[0]
  const [titulo, mensaje] = aviso?.args ?? ['']
  const anuncio = aviso && [titulo, mensaje].filter(Boolean).join('. ')

  // Por el texto y no por el aviso: un reemplazo no se anuncia otra vez. Entre dos avisos la pausa lo deja vacío.
  useEffect(() => {
    if (anuncio !== undefined) AccessibilityInfo.announceForAccessibility(anuncio)
  }, [anuncio])

  if (!aviso) return null

  /** Lo pedido por última vez para este aviso, o nada si ya se cerró: un toque puede llegar antes de redibujar. */
  const vigente = () => pendientes.current.find((a) => a.id === aviso.id)?.args

  /** Un solo disparo, y siempre de lo vigente: un botón dibujado antes de un reemplazo no corre lo reemplazado. */
  const cerrar = (elegir: (args: ArgumentosDeAviso) => AlertButton['onPress']) => {
    const args = vigente()
    if (!args) return
    pendientes.current = pendientes.current.filter((a) => a.id !== aviso.id)
    setCola((c) => c.slice(1))
    setEnPausa(true)
    correr(elegir(args))
  }

  // Con su lugar en lo pedido, que es el mismo en un reemplazo (tiene los mismos textos en el mismo orden).
  const lista = botonesDe(aviso.args).map((b, lugar) => ({ ...b, lugar }))
  // Por grupos y no con `sort`: dentro de un mismo estilo queda el orden en que se pasaron.
  const ordenados = ORDEN.flatMap((estilo) => lista.filter((b) => (b.style ?? 'default') === estilo))
  const destructivo = lista.some((b) => b.style === 'destructive')

  return (
    <ConfirmModal
      visible
      title={titulo ?? ''}
      message={mensaje ?? undefined}
      variant={destructivo ? 'danger' : 'primary'}
      onConfirm={() => {}}
      // El atrás de Android: solo cierra un aviso `cancelable`, y sin correr ningún botón.
      onCancel={() => { if (vigente()?.[3]?.cancelable) cerrar((args) => args[3]?.onDismiss) }}
      footer={
        <View style={{ gap: space[2], alignSelf: 'stretch' }}>
          {ordenados.map((b) => (
            <Button
              key={`${aviso.id}-${b.lugar}`}
              label={b.text ?? 'OK'}
              variant={VARIANTE[b.style ?? 'default']}
              onPress={() => cerrar((args) => botonesDe(args)[b.lugar].onPress)}
            />
          ))}
        </View>
      }
    />
  )
}
