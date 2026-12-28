import React from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { maxFontScale, radii, space, typeScale, useColors, useIsDark, type ForwardColors } from '@/libs/theme'
import { PressableFx } from './PressableFx'
import { marcaDeHecho } from './marcaDeHecho'

/**
 * `listo`: la acción que cierra un trabajo terminado (verde de "bien", `marcaDeHecho`). `peligroContorno`:
 * destructivo que no compite con nada, con el texto en rojo; el sólido queda para confirmar. `peligroContornoNeutro`: el mismo contorno
 * de peligro pero con el texto normal (decisión del dueño: "Cerrar sesión" en texto normal). `peligroFuerte`: rojo
 * pleno con texto blanco para el destructivo de las ventanas (maqueta 06); las hojas siguen con `peligro`.
 */
export type ButtonVariant = 'primario' | 'secundario' | 'peligro' | 'peligroFuerte' | 'peligroContorno' | 'peligroContornoNeutro' | 'listo'
/**
 * `md` 56 (filas y diálogos), `lg` 64 (el botón principal de ancho completo del pie, spec FWD §4)
 * y `xl` 72 con texto 19 (la consola del chofer: se lee al sol, con una mano).
 */
export type ButtonSize = 'md' | 'lg' | 'xl'
const ALTO: Record<ButtonSize, number> = { md: 56, lg: 64, xl: 72 }

interface ButtonProps {
  label: string
  onPress: () => void
  variant?: ButtonVariant
  size?: ButtonSize
  /** Ícono a la izquierda del texto (el estado nunca va solo en el color). */
  icon?: LucideIcon
  /** Ícono a la derecha del texto (p. ej. un chevron en "Continuar"). */
  iconoFinal?: LucideIcon
  disabled?: boolean
  loading?: boolean
  accessibilityLabel?: string
  testID?: string
}

/** Contorno (2 px) solo en los destructivos suaves; el secundario va con relleno gris. `ondas`: color del ripple. */
function paleta(c: ForwardColors, variant: ButtonVariant, inactivo: boolean) {
  if (inactivo) return { fondo: c.surfaceAlt, texto: c.textMuted, borde: null, ondas: c.border }
  if (variant === 'peligro') return { fondo: c.dangerFill, texto: c.onState, borde: null, ondas: c.ink }
  if (variant === 'peligroFuerte') return { fondo: c.dangerStrong, texto: c.onDangerStrong, borde: null, ondas: c.onDangerStrong }
  if (variant === 'peligroContorno') return { fondo: c.surface, texto: c.chip.anulado.text, borde: c.chip.anulado.text, ondas: c.border }
  if (variant === 'peligroContornoNeutro') return { fondo: 'transparent', texto: c.text, borde: c.dangerFill, ondas: c.surfaceAlt }
  if (variant === 'secundario') return { fondo: c.surfaceAlt, texto: c.text, borde: null, ondas: c.border }
  if (variant === 'listo') {
    const { fondo, tinta } = marcaDeHecho(c)
    return { fondo, texto: tinta, borde: null, ondas: tinta }
  }
  return { fondo: c.primaryBg, texto: c.primaryFg, borde: null, ondas: c.primaryFg }
}

/** Botón FWD: rectángulo redondeado de 56 de alto como mínimo (`lg` 64, `xl` 72), texto 800. Presionado: escala 0.95 (PressableFx). */
export function Button({
  label,
  onPress,
  variant = 'primario',
  size = 'md',
  icon: Icono,
  iconoFinal: IconoFinal,
  disabled = false,
  loading = false,
  accessibilityLabel,
  testID,
}: ButtonProps) {
  const colors = useColors()
  const oscuro = useIsDark()
  const inactivo = disabled || loading
  // Cargando conserva el color de la variante; solo deshabilitado se apaga.
  const xl = size === 'xl'
  const p = paleta(colors, variant, disabled)

  return (
    <PressableFx
      // Con `android_ripple`, Android conserva el fondo nativo viejo cuando el tema cambia en vivo: el texto se
      // repinta y el fondo no. Remontar cuando cambia el tema lo corrige.
      key={oscuro ? 'oscuro' : 'claro'}
      testID={testID}
      onPress={inactivo ? undefined : onPress}
      disabled={inactivo}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactivo, busy: loading }}
      // Estilo fijo y no una función de `pressed` (regla de pressableEstiloFijo.test.ts). El toque se marca con el
      // ripple nativo.
      android_ripple={inactivo ? undefined : { color: p.ondas }}
      style={{
        // Minimum, not fixed: a label on two lines or a large system font grows the button instead of being clipped.
        minHeight: ALTO[size],
        paddingVertical: space[2],
        paddingHorizontal: space[6],
        borderRadius: radii.botonRecto,
        ...(p.borde ? { borderWidth: 2, borderColor: p.borde } : null),
        backgroundColor: p.fondo,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], maxWidth: '100%' }}>
        {loading && <ActivityIndicator size="small" color={p.texto} />}
        {Icono ? <Icono size={xl ? 26 : 20} color={p.texto} strokeWidth={2.5} /> : null}
        <Text numberOfLines={2} maxFontSizeMultiplier={maxFontScale} style={{ ...(xl ? typeScale.seccionGrande : typeScale.cuerpoDestacado), color: p.texto, flexShrink: 1, textAlign: 'center' }}>{label}</Text>
        {IconoFinal ? <IconoFinal testID="icono-final" size={xl ? 26 : 20} color={p.texto} strokeWidth={2.5} /> : null}
      </View>
    </PressableFx>
  )
}
