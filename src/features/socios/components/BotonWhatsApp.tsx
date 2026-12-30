import React from 'react'
import { Linking, Pressable } from 'react-native'
import { MessageCircle } from 'lucide-react-native'
import { urlWhatsApp } from '@/features/clientes/lib/contacto'
import { radii, useColors } from '@/libs/theme'

export interface BotonWhatsAppProps {
  telefono?: string | null
  /** Con quién se abre el chat: lo lee el lector de pantalla. */
  nombre: string
  onSinTelefono: () => void
  /** La fila de atrás ya es gris (elegida en la tablet): el círculo va en `surface` para que se siga viendo. */
  sobreGris?: boolean
}

/** WhatsApp a un toque. Sin teléfono queda gris y, al tocarlo, avisa (no se deshabilita: hay que poder cargarlo). */
export function BotonWhatsApp({ telefono, nombre, onSinTelefono, sobreGris = false }: BotonWhatsAppProps) {
  const c = useColors()
  const url = urlWhatsApp(telefono)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={url ? `WhatsApp a ${nombre}` : `WhatsApp a ${nombre}, sin teléfono`}
      onPress={() => { if (url) void Linking.openURL(url); else onSinTelefono() }}
      android_ripple={{ color: c.border }}
      style={{ width: 44, height: 44, borderRadius: radii.pastilla, backgroundColor: sobreGris ? c.surface : c.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
    >
      <MessageCircle size={22} color={url ? c.brandInk : c.textSecondary} />
    </Pressable>
  )
}
