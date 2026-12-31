import React from 'react'
import { Pressable, Text, useWindowDimensions, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'

/** Piezas de la ficha de un socio (clientes y proveedores): datos, acción, sección y cifra. */

/** Botones del pie: cada uno ocupa según su texto y se reparten lo que sobra, así entran en un renglón en pantallas angostas. */
export const CRECE = { flexGrow: 1, flexShrink: 1 } as const

/** Narrowest an action gets at system font 1; scales with the font so its word ("WhatsApp") is never split. */
const ANCHO_MINIMO_DE_ACCION = 72

/** Un dato: la etiqueta en gris y el valor en negrita debajo. */
export function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const c = useColors()
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{etiqueta}</Text>
      <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{valor}</Text>
    </View>
  )
}

/** Los datos de un bloque, separados por una línea fina. Los que no están cargados no se muestran; si no hay ninguno, lo dice. */
export function Datos({ filas }: { filas: readonly { etiqueta: string; valor?: string | null }[] }) {
  const c = useColors()
  const cargadas = filas.flatMap(({ etiqueta, valor }) => (valor?.trim() ? [{ etiqueta, valor }] : []))
  if (cargadas.length === 0) return <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Sin cargar</Text>
  return (
    <View style={{ gap: space[3] }}>
      {cargadas.map((fila, i) => (
        <View key={fila.etiqueta} testID="fila-de-dato" style={i === 0 ? undefined : { borderTopWidth: 1, borderTopColor: c.border, paddingTop: space[3] }}>
          <Dato {...fila} />
        </View>
      ))}
    </View>
  )
}

/** Acción de la ficha, con el aspecto de la acción secundaria: relleno gris y sin borde. */
export function Accion({ icono: Icono, label, onPress }: { icono: LucideIcon; label: string; onPress: () => void }) {
  const c = useColors()
  const { fontScale } = useWindowDimensions()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: c.border }}
      style={{
        // The row wraps: with a large font the last action goes to the next line instead of squeezing all of them.
        // The basis is the minimum, not 0: Yoga measures a wrapped row with basis 0 too short and the next block covers it.
        flexGrow: 1,
        flexBasis: ANCHO_MINIMO_DE_ACCION * fontScale,
        minWidth: ANCHO_MINIMO_DE_ACCION * fontScale,
        minHeight: 64,
        paddingVertical: space[1],
        borderRadius: radii.fila,
        backgroundColor: c.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[1],
        overflow: 'hidden',
      }}
    >
      <Icono size={22} color={c.brandInk} />
      <Text style={{ ...typeScale.secundario, color: c.text, textAlign: 'center', paddingBottom: space[1] }}>{label}</Text>
    </Pressable>
  )
}

/**
 * Tarjeta sin borde de la ficha o del formulario, con el título adentro si lo hay.
 * `sinRelleno`: sin margen interno, para filas que llegan al borde (compras recientes). `holgada`: separación de 16
 * entre campos, como los grupos del formulario de cliente. Por defecto, la tarjeta de siempre.
 */
export function Seccion({ titulo, children, testID, sinRelleno = false, holgada = false, accion }: {
  titulo?: string; children: React.ReactNode; testID?: string; sinRelleno?: boolean; holgada?: boolean
  /** Acción de texto a la derecha del título ("Editar", "Ver todos"). Solo se muestra si hay `titulo`. */
  accion?: { label: string; icono?: LucideIcon; onPress: () => void }
}) {
  const c = useColors()
  return (
    <View
      testID={testID}
      style={{ backgroundColor: c.surface, borderRadius: radii.tarjetaGrande, ...(sinRelleno ? { overflow: 'hidden' } : { padding: space[5], gap: holgada ? space[4] : space[3] }) }}
    >
      {titulo && accion ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}>
          <View style={{ flexShrink: 1 }}><TituloDeSeccion>{titulo}</TituloDeSeccion></View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={accion.label}
            accessibilityHint={titulo}
            onPress={accion.onPress}
            android_ripple={{ color: c.border }}
            style={{ minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space[1], marginVertical: -space[2], marginLeft: 'auto' }}
          >
            {accion.icono ? <accion.icono size={18} color={c.brandInk} /> : null}
            <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>{accion.label}</Text>
          </Pressable>
        </View>
      ) : titulo ? <TituloDeSeccion>{titulo}</TituloDeSeccion> : null}
      {children}
    </View>
  )
}

/** Título de un bloque de la ficha (fuera o dentro de su tarjeta). */
export function TituloDeSeccion({ children }: { children: string }) {
  const c = useColors()
  return <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>{children}</Text>
}
