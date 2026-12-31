import React, { useEffect, useRef } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { BottomSheet } from '@/core/ui/fw/BottomSheet'
import { MODAL_FADE_MS } from '@/features/catalogo/components/GenerandoCatalogoModal'
import { space, typeScale, useColors } from '@/libs/theme'

export interface OpcionDeSocio {
  clave: string
  icono: LucideIcon
  label: string
  /** Dato a la derecha (el teléfono, "Me debe $ X"). Con `\n` va en dos renglones. */
  detalle?: string
  onPress: () => void
}

export interface MenuDeSocioProps {
  visible: boolean
  onClose: () => void
  titulo: string
  subtitulo?: string
  opciones: OpcionDeSocio[]
}

/**
 * Menú de acciones de un cliente o proveedor, en una hoja inferior.
 * Para abrir otra hoja desde una opción alcanza con abrirla en su `onPress`: el menú primero se cierra y llama a
 * `onPress` recién cuando terminó la salida del Modal (iOS no abre uno mientras se cierra otro).
 * El consumidor tiene que dejar este componente montado y cerrarlo solo con `visible`.
 */
export function MenuDeSocio({ visible, onClose, titulo, subtitulo, opciones }: MenuDeSocioProps) {
  const c = useColors()
  const elegida = useRef(false)
  useEffect(() => { if (visible) elegida.current = false }, [visible])

  const elegir = (opcion: OpcionDeSocio) => {
    if (elegida.current) return
    elegida.current = true
    onClose()
    requestAnimationFrame(() => { setTimeout(opcion.onPress, MODAL_FADE_MS) })
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel={`Acciones de ${titulo}`}>
      <View style={{ gap: space[1] }}>
        <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>{titulo}</Text>
        {subtitulo ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{subtitulo}</Text> : null}
      </View>
      <ScrollView style={{ flexShrink: 1 }}>
        {opciones.map((opcion, i) => (
          <Pressable
            key={opcion.clave}
            accessibilityRole="button"
            accessibilityLabel={[opcion.label, opcion.detalle?.replace('\n', ', ')].filter(Boolean).join(', ')}
            onPress={() => elegir(opcion)}
            android_ripple={{ color: c.border }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56, paddingVertical: space[2], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.border }}
          >
            <opcion.icono size={22} color={c.brandInk} />
            {/* The detail drops below the label when both do not fit, instead of being squeezed into broken words. */}
            <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[3] }}>
              <Text style={{ ...typeScale.cuerpoDestacado, color: c.text, flexGrow: 1, flexShrink: 0, maxWidth: '100%' }}>{opcion.label}</Text>
              {opcion.detalle ? <Text style={{ ...typeScale.secundario, color: c.textSecondary, flexShrink: 1, textAlign: 'right', marginLeft: 'auto' }}>{opcion.detalle}</Text> : null}
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </BottomSheet>
  )
}
