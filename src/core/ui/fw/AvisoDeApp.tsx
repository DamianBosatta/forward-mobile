import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, View, type AlertButton } from 'react-native'
import { registrarAnfitrionDeAvisos, type ArgumentosDeAviso } from '@/core/avisos/avisar'
import { logger } from '@/core/utils/logger'
import { space } from '@/libs/theme'
import { ConfirmModal } from '../ConfirmModal'
import { Button, type ButtonVariant } from './Button'

interface Aviso { id: number; args: ArgumentosDeAviso; cerrado: boolean }

/** Entre un aviso y el siguiente la ventana se va: un doble toque no cae en un botón del que viene. */
const PAUSA_ENTRE_AVISOS = 300

/** Apilados a lo ancho: el destructivo arriba, después el principal y cancelar abajo (maqueta 06). */
const ORDEN = ['destructive', 'default', 'cancel'] as const
const VARIANTE: Record<(typeof ORDEN)[number], ButtonVariant> = { destructive: 'peligro', default: 'primario', cancel: 'secundario' }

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
 * sigue aunque cambie la pantalla. Los que llegan con uno abierto esperan y salen en orden.
 */
export function AvisoDeAppHost() {
  const [cola, setCola] = useState<Aviso[]>([])
  const [enPausa, setEnPausa] = useState(false)
  const ultimoId = useRef(0)

  useEffect(() => registrarAnfitrionDeAvisos((...args) => {
    ultimoId.current += 1
    const aviso = { id: ultimoId.current, args, cerrado: false }
    setCola((c) => [...c, aviso])
  }), [])

  useEffect(() => {
    if (!enPausa) return
    const espera = setTimeout(() => setEnPausa(false), PAUSA_ENTRE_AVISOS)
    return () => clearTimeout(espera)
  }, [enPausa])

  const aviso = enPausa ? undefined : cola[0]
  const [titulo, mensaje, botones, opciones] = aviso?.args ?? ['']

  useEffect(() => {
    if (aviso) AccessibilityInfo.announceForAccessibility(aviso.args.slice(0, 2).filter(Boolean).join('. '))
  }, [aviso])

  if (!aviso) return null

  /** Un solo disparo: la marca va en el aviso, no en el estado, porque dos toques llegan antes de redibujar. */
  const cerrar = (hacer?: AlertButton['onPress']) => {
    if (aviso.cerrado) return
    aviso.cerrado = true
    setCola((c) => c.slice(1))
    setEnPausa(true)
    correr(hacer)
  }

  const lista: AlertButton[] = botones?.length ? botones : [{ text: 'OK' }]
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
      onCancel={() => { if (opciones?.cancelable) cerrar(opciones.onDismiss) }}
      footer={
        <View accessibilityRole="alert" style={{ gap: space[2], alignSelf: 'stretch' }}>
          {ordenados.map((b, i) => (
            <Button
              key={`${aviso.id}-${i}`}
              label={b.text ?? 'OK'}
              variant={VARIANTE[b.style ?? 'default']}
              onPress={() => cerrar(b.onPress)}
            />
          ))}
        </View>
      }
    />
  )
}
