import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated'
import { radii, shadowMd, space, typeScale, useColors, useIsDark } from '@/libs/theme'
import { Button } from '@/core/ui/fw'
import { safeHaptics } from '@/core/utils/haptics'
import { diaBajoElDedo, motivoParaNoMover, resultadoDeSoltar, velocidadDeBorde, type ZonaDeDia } from './arrastre'
import { medir } from './medir'
import { horaDeEvento } from './resumen'
import { TarjetaDeEvento } from './TarjetaDeEvento'
import type { EventoCalendario } from '@/libs/api-client/calendario'
import type { ViajeDeLaTarea } from './reprogramar'

/** Mantener apretado esto levanta la tarjeta. */
const APRETAR_MS = 500
const MOTIVO_MS = 4000
const CUADRO_MS = 16

interface Opciones {
  hoy: string
  /** Las fechas de la semana que se ve: las medidas de otras semanas no cuentan. */
  dias: string[]
  onSoltar: (evento: EventoCalendario, destino: string) => void
}

/** El arrastre de la semana: qué tarjeta está levantada, sobre qué día, y el motivo cuando una no se mueve. */
export function useArrastre({ hoy, dias, onSoltar }: Opciones) {
  const scroll = useRef<ScrollViewInstance>(null)
  const lista = useRef<ViewInstance>(null)
  /** Dónde empieza la semana dentro de lo que se desplaza. Por layout y no con `measure`: en el teléfono la ref de la semana llega vacía. */
  const inicio = useRef(0)
  const zonas = useRef(new Map<string, ZonaDeDia>())
  const desplazado = useRef(0)
  const altos = useRef({ contenido: 0, lista: 0 })
  const geo = useRef({ listaArriba: 0, listaAbajo: 0 })
  const dedo = useRef(0)
  const origen = useRef<EventoCalendario | null>(null)
  const destino = useRef<string | null>(null)
  const reloj = useRef<ReturnType<typeof setInterval> | null>(null)
  const y = useSharedValue(0)
  const [levantado, setLevantado] = useState<{ evento: EventoCalendario; destino: string | null } | null>(null)
  const [motivo, setMotivo] = useState<{ clave: string; texto: string; viaje: ViajeDeLaTarea | null } | null>(null)

  const parar = useCallback(() => {
    if (reloj.current) clearInterval(reloj.current)
    reloj.current = null
  }, [])
  useEffect(() => parar, [parar])

  useEffect(() => {
    if (!motivo || motivo.viaje) return
    const t = setTimeout(() => setMotivo(null), MOTIVO_MS)
    return () => clearTimeout(t)
  }, [motivo])

  const actualizar = () => {
    const g = geo.current
    if (!g.listaAbajo) return // todavía sin medir
    y.value = dedo.current - g.listaArriba - 30
    const enSemana = dedo.current - g.listaArriba + desplazado.current - inicio.current
    const dia = diaBajoElDedo([...zonas.current.values()].filter((z) => dias.includes(z.fecha)), enSemana)
    if (dia === destino.current || !origen.current) return
    destino.current = dia
    setLevantado({ evento: origen.current, destino: dia })
  }

  const correrSiHaceFalta = () => {
    if (!geo.current.listaAbajo) return // todavía sin medir
    const paso = velocidadDeBorde(dedo.current, geo.current.listaArriba, geo.current.listaAbajo)
    if (!paso) return
    const tope = Math.max(0, altos.current.contenido - altos.current.lista)
    const hasta = Math.min(tope, Math.max(0, desplazado.current + paso))
    if (hasta === desplazado.current) return
    desplazado.current = hasta
    scroll.current?.scrollTo({ y: hasta, animated: false })
    actualizar()
  }

  return {
    scroll, lista, levantado, motivo, hoy, y,
    propsDeLaLista: {
      scrollEnabled: !levantado,
      scrollEventThrottle: CUADRO_MS,
      onScroll: (e: { nativeEvent: { contentOffset: { y: number } } }) => { desplazado.current = e.nativeEvent.contentOffset.y },
      onContentSizeChange: (_ancho: number, alto: number) => { altos.current.contenido = alto },
    },
    medirInicio: (top: number) => { inicio.current = top },
    medirDia: (fecha: string, top: number, alto: number) => { zonas.current.set(fecha, { fecha, top, alto }) },
    mostrarMotivo: (e: EventoCalendario) => {
      const texto = motivoParaNoMover(e)
      setMotivo(texto ? { clave: e.clave, texto, viaje: e.viaje ?? null } : null)
    },
    cerrarMotivo: () => setMotivo(null),
    levantar: (e: EventoCalendario, absoluteY: number) => {
      setMotivo(null)
      origen.current = e
      destino.current = e.fecha
      dedo.current = absoluteY
      geo.current.listaAbajo = 0
      medir(lista, (arriba, alto) => {
        geo.current.listaArriba = arriba
        geo.current.listaAbajo = arriba + alto
        altos.current.lista = alto
        y.value = dedo.current - arriba - 30
      })
      setLevantado({ evento: e, destino: e.fecha })
      parar()
      reloj.current = setInterval(correrSiHaceFalta, CUADRO_MS)
    },
    seguir: (absoluteY: number) => {
      dedo.current = absoluteY
      actualizar()
    },
    soltar: (conExito: boolean) => {
      parar()
      const evento = origen.current
      origen.current = null
      setLevantado(null)
      if (!evento || !conExito) return
      const resultado = resultadoDeSoltar(evento.fecha, destino.current, hoy)
      if (resultado === 'pasado') safeHaptics.notification('error')
      if (resultado === 'mover') onSoltar(evento, destino.current!)
    },
  }
}

export type Arrastre = ReturnType<typeof useArrastre>

interface PropsDeTarjeta {
  evento: EventoCalendario
  arrastre: Arrastre
  onAbrir: () => void
  onReprogramar: () => void
  onVerViaje?: (viaje: ViajeDeLaTarea) => void
}

/** La tarjeta de la semana: la que se puede mover se levanta manteniéndola apretada; la que no, dice por qué. */
export function TarjetaArrastrable({ evento, arrastre, onAbrir, onReprogramar, onVerViaje }: PropsDeTarjeta) {
  const c = useColors()
  const noSeMueve = motivoParaNoMover(evento)
  const motivo = arrastre.motivo?.clave === evento.clave ? arrastre.motivo : null
  const tarjeta = (
    <TarjetaDeEvento
      evento={evento}
      onPress={() => { arrastre.cerrarMotivo(); onAbrir() }}
      onLongPress={noSeMueve ? () => arrastre.mostrarMotivo(evento) : undefined}
      onReprogramar={evento.puedeMover ? onReprogramar : noSeMueve ? () => arrastre.mostrarMotivo(evento) : undefined}
    />
  )
  if (evento.puedeMover) {
    const gesto = Gesture.Pan()
      .activateAfterLongPress(APRETAR_MS)
      .runOnJS(true)
      .withTestId(`arrastre-${evento.clave}`)
      .onStart((e) => arrastre.levantar(evento, e.absoluteY))
      .onUpdate((e) => arrastre.seguir(e.absoluteY))
      .onEnd((_e, conExito) => arrastre.soltar(conExito))
    return (
      <GestureDetector gesture={gesto}>
        <View collapsable={false} style={{ opacity: arrastre.levantado?.evento.clave === evento.clave ? 0.4 : 1 }}>{tarjeta}</View>
      </GestureDetector>
    )
  }
  return (
    <View style={{ gap: space[1] }}>
      {tarjeta}
      {motivo ? (
        <View accessibilityLiveRegion="polite" style={{ backgroundColor: c.surface, borderRadius: radii.fila, borderWidth: 1, borderColor: c.border, padding: space[3], gap: space[2] }}>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Cierra el aviso"
            onPress={arrastre.cerrarMotivo}
            android_ripple={{ color: c.surfaceAlt }}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ ...typeScale.secundario, color: c.text }}>{motivo.texto}</Text>
          </Pressable>
          {motivo.viaje && onVerViaje ? <Button label="Ver el viaje" variant="secundario" onPress={() => onVerViaje(motivo.viaje!)} /> : null}
        </View>
      ) : null}
    </View>
  )
}

/** La copia que sigue al dedo mientras la tarjeta está levantada. */
export function TarjetaLevantada({ arrastre }: { arrastre: Arrastre }) {
  const c = useColors()
  const sombra = shadowMd[useIsDark() ? 'dark' : 'light']
  const quieto = useReducedMotion()
  const estilo = useAnimatedStyle(() => ({ top: arrastre.y.value }))
  if (!arrastre.levantado) return null
  const { evento } = arrastre.levantado
  const hora = horaDeEvento(evento)
  return (
    <Animated.View
      testID="tarjeta-levantada"
      pointerEvents="none"
      style={[{ position: 'absolute', left: space[6], right: space[6], backgroundColor: c.surface, borderRadius: radii.fila, padding: space[4], gap: space[1], transform: [{ scale: quieto ? 1 : 1.03 }], ...sombra }, estilo]}
    >
      {arrastre.levantado.destino && arrastre.levantado.destino < arrastre.hoy ? (
        <Text accessibilityLiveRegion="polite" style={{ ...typeScale.etiqueta, color: c.text }}>Día pasado</Text>
      ) : null}
      {hora ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{hora}</Text> : null}
      <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{evento.titulo}</Text>
    </Animated.View>
  )
}
