import React from 'react'
import { Pressable, Text, View, type TextStyle } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { MotivoDeMarca, Notice, pesoSemibold } from '@/core/ui/fw'
import { PressableFx } from '@/core/ui/fw/PressableFx'

/**
 * Piezas de Inicio con el modelo de la venta y de la galería v2 (propuesta de Inicio, frames 1 a 9):
 * el hero, las listas como filas de una tarjeta, los títulos de sección, los avisos con
 * "Reintentar" y los bloques de carga. Presentacionales: reciben todo por props.
 */

/** Tarjeta protagonista (dirección C): superficie neutra plana; el color queda para el triángulo y los estados. */
function useTarjetaHero() {
  const c = useColors()
  return { backgroundColor: c.surface, borderRadius: radii.tarjetaPlana, padding: space[5], minHeight: 168, justifyContent: 'center' as const }
}
/** La cifra protagonista del hero (spec §3: 38-40, 800, cifras tabulares). */
const CIFRA_HERO: TextStyle = { ...typeScale.numeroProtagonista, ...importe }

const TOCABLE = { minHeight: 44, minWidth: 44, justifyContent: 'center' as const }

export function HeroDeInicio({ etiqueta, cifra, meta, atencion = false, accessibilityLabel, children, testID }: {
  etiqueta: string
  cifra: string
  meta?: string | null
  /** La cifra pide atención (por ejemplo, productos bajo el mínimo): se pinta con el color de ese estado. */
  atencion?: boolean
  accessibilityLabel?: string
  children?: React.ReactNode
  testID?: string
}) {
  const c = useColors()
  const tarjeta = useTarjetaHero()
  return (
    <View testID={testID} style={{ ...tarjeta, gap: space[2], overflow: 'hidden' }}>
      <MotivoDeMarca />
      <View accessible accessibilityLabel={accessibilityLabel ?? [`${etiqueta}: ${cifra}`, meta].filter(Boolean).join(', ')} style={{ gap: space[1], paddingRight: space[8] }}>
        <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{etiqueta}</Text>
        <Text style={[CIFRA_HERO, { color: atencion ? c.chip.porAutorizar.text : c.text }]} numberOfLines={1} adjustsFontSizeToFit>{cifra}</Text>
        {meta ? <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{meta}</Text> : null}
      </View>
      {children ? <View style={{ marginTop: space[1] }}>{children}</View> : null}
    </View>
  )
}

/** Hero mientras carga: bloques con su forma en lugar de la ruedita (frame 3). */
export function HeroCargando({ accessibilityLabel }: { accessibilityLabel: string }) {
  const c = useColors()
  const tarjeta = useTarjetaHero()
  return (
    <View
      testID="hero-cargando"
      accessible
      accessibilityLabel={accessibilityLabel}
      style={{ ...tarjeta, gap: space[3] }}
    >
      <View style={{ height: space[4], width: '40%', borderRadius: radii.entradaDeTexto, backgroundColor: c.surface2 }} />
      <View style={{ height: space[8], width: '70%', borderRadius: radii.entradaDeTexto, backgroundColor: c.surface2 }} />
    </View>
  )
}

/** Bloque gris con la forma de una tarjeta mientras carga (frame 3). */
export function BloqueCargando({ accessibilityLabel }: { accessibilityLabel: string }) {
  const c = useColors()
  return <View testID="bloque-cargando" accessible accessibilityLabel={accessibilityLabel} style={{ height: 76, borderRadius: radii.tarjetaPlana, backgroundColor: c.surface2 }} />
}

/** Título de sección con un enlace opcional a la derecha ("Todos los clientes", "Ver todo"). */
export function SeccionDeInicio({ titulo, enlace, children }: { titulo: string; enlace?: { label: string; onPress: () => void } | null; children: React.ReactNode }) {
  const c = useColors()
  return (
    <View style={{ gap: space[2] }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}>
        <Text accessibilityRole="header" style={[typeScale.titulo, { color: c.text, flexShrink: 1 }]}>{titulo}</Text>
        {enlace ? (
          <Pressable accessibilityRole="link" accessibilityLabel={enlace.label} onPress={enlace.onPress} style={TOCABLE}>
            <Text style={[typeScale.secundario, pesoSemibold, { color: c.brandInk }]}>{enlace.label}</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  )
}

/** Filas sueltas como tarjetas planas sobre `bg`, sin bordes ni sombras: las separa el contraste y el espacio (receta `.row`). */
export function ListaEnTarjeta({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const c = useColors()
  const filas = React.Children.toArray(children).filter(Boolean)
  return (
    <View testID={testID} style={{ gap: space[2] }}>
      {filas.map((f, i) => (
        <View key={i} style={{ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana, overflow: 'hidden' }}>{f}</View>
      ))}
    </View>
  )
}

export type TonoPunto = 'neutro' | 'atencion' | 'peligro' | 'info'

/**
 * Una fila de lista: a la izquierda un punto de color o un avatar, título y apoyo, algo a la derecha
 * (un importe) y la flecha solo si tiene a dónde ir. Sin `onPress` se lee, no se toca.
 */
export function FilaDeInicio({ titulo, apoyo, izquierda, punto, derecha, derechaBaja, onPress, accessibilityLabel, testID }: {
  titulo: string
  apoyo?: string | null
  izquierda?: React.ReactNode
  punto?: TonoPunto
  derecha?: React.ReactNode
  /** Lo de la derecha baja de renglón cuando no entra al lado del título. */
  derechaBaja?: boolean
  onPress?: () => void
  accessibilityLabel?: string
  testID?: string
}) {
  const c = useColors()
  const colorPunto = { neutro: c.textSecondary, atencion: c.warning, peligro: c.dangerFill, info: c.info }
  const etiqueta = accessibilityLabel ?? [titulo, apoyo].filter(Boolean).join('. ')
  const estilo = { minHeight: 68, flexDirection: 'row' as const, alignItems: 'center' as const, gap: space[3], paddingVertical: space[3], paddingLeft: space[4], paddingRight: onPress ? space[1] : space[4], ...(derechaBaja ? { flexWrap: 'wrap' as const, alignContent: 'center' as const, rowGap: 0 } : null) }
  // `derechaBaja` va sin flexShrink: con crecer y achicar juntos, Yoga mide el único hijo flexible en 0 y la fila nunca baja de renglón.
  const contenido = (
    <>
      {punto ? <View testID={testID ? `${testID}-punto` : undefined} style={{ width: space[3], height: space[3], borderRadius: radii.pastilla, backgroundColor: colorPunto[punto] }} /> : null}
      {izquierda}
      <View testID={testID ? `${testID}-textos` : undefined} style={derechaBaja ? { flexGrow: 1, flexBasis: 'auto', maxWidth: '100%' } : { flex: 1, minWidth: 0 }}>
        <Text style={[typeScale.cuerpoDestacado, { color: c.text }]} numberOfLines={2}>{titulo}</Text>
        {apoyo ? <Text style={[typeScale.secundario, { color: c.textSecondary }]} numberOfLines={2}>{apoyo}</Text> : null}
      </View>
      {derecha}
      {onPress ? <ChevronRight size={20} color={c.textSecondary} strokeWidth={2} /> : null}
    </>
  )
  if (!onPress) {
    return <View testID={testID} accessible accessibilityLabel={etiqueta} style={estilo}>{contenido}</View>
  }
  return (
    <PressableFx testID={testID} accessibilityRole="button" accessibilityLabel={etiqueta} onPress={onPress} android_ripple={{ color: c.surface2 }} style={estilo}>
      {contenido}
    </PressableFx>
  )
}

/** Etiqueta con su importe o dato a la derecha; si no entran en un renglón (tablet vertical, letra grande), el importe baja. */
export function CifraDeInicio({ etiqueta, valor, testID }: { etiqueta: string; valor: string; testID?: string }) {
  return <FilaDeInicio testID={testID} titulo={etiqueta} accessibilityLabel={`${etiqueta}: ${valor}`} derechaBaja derecha={<ImporteDeFila texto={valor} />} />
}

/** Importe a la derecha de una fila (frame 8 de la venta): cifras tabulares, sin cortar. */
function ImporteDeFila({ texto }: { texto: string }) {
  const c = useColors()
  return <Text style={[typeScale.titulo, importe, { color: c.text, textAlign: 'right', marginLeft: 'auto' }]} numberOfLines={1}>{texto}</Text>
}

/** Error de una sección con el texto de hoy y "Reintentar" (frames 3 y 8). */
export function ErrorConReintentar({ texto, detalle, accessibilityLabel, onReintentar }: { texto: string; detalle?: string | null; accessibilityLabel: string; onReintentar: () => void }) {
  const c = useColors()
  return (
    <View style={{ gap: space[1], alignItems: 'stretch' }}>
      <Notice tone="peligro">{texto}</Notice>
      {detalle ? <Text style={[typeScale.secundario, { color: c.text }]}>{detalle}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onReintentar} style={[TOCABLE, { alignSelf: 'flex-start' }]}>
        <Text style={[typeScale.secundario, pesoSemibold, { color: c.brandInk }]}>Reintentar</Text>
      </Pressable>
    </View>
  )
}

/** Texto suelto dentro de una tarjeta (vacíos: "Todavía no hay ventas hoy."). */
export function TarjetaDeTexto({ texto }: { texto: string }) {
  const c = useColors()
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana, padding: space[4] }}>
      <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{texto}</Text>
    </View>
  )
}
