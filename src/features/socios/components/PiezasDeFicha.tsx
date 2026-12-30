import React from 'react'
import { Pressable, Text, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'

/** Piezas de la ficha de un socio (clientes y proveedores): dato, acción, sección y cifra. */
export function Dato({ etiqueta, valor, etiquetaChica = false }: { etiqueta: string; valor?: string | null; etiquetaChica?: boolean }) {
  const c = useColors()
  if (!valor?.trim()) return null
  return (
    <View style={{ gap: etiquetaChica ? 2 : space[1] }}>
      {/* `etiquetaChica`: etiqueta 12/600 arriba del valor, como las filas de solo lectura de la venta (ficha de cliente). */}
      <Text style={{ ...(etiquetaChica ? typeScale.etiqueta : typeScale.secundario), color: c.textSecondary }}>{etiqueta}</Text>
      <Text style={{ ...typeScale.cuerpo, color: c.text }}>{valor}</Text>
    </View>
  )
}

/** Acción de la ficha, con el aspecto de la acción secundaria: relleno gris y sin borde. */
export function Accion({ icono: Icono, label, onPress }: { icono: LucideIcon; label: string; onPress: () => void }) {
  const c = useColors()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: c.border }}
      style={{
        flex: 1,
        minWidth: 72,
        minHeight: 64,
        borderRadius: radii.fila,
        backgroundColor: c.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[1],
        overflow: 'hidden',
      }}
    >
      <Icono size={22} color={c.brandInk} />
      <Text style={{ ...typeScale.secundario, color: c.text }}>{label}</Text>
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
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}>
          <View style={{ flexShrink: 1 }}><TituloDeSeccion>{titulo}</TituloDeSeccion></View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={accion.label}
            accessibilityHint={titulo}
            onPress={accion.onPress}
            android_ripple={{ color: c.border }}
            style={{ minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space[1], marginVertical: -space[2] }}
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
