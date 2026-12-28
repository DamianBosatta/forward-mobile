import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { Bell, CalendarDays, type LucideIcon } from 'lucide-react-native'
import { ALTO_DE_PASTILLA, marcaDePastilla, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'

export type VistaCalendarioAvisos = 'calendario' | 'avisos'

/**
 * "Calendario | Avisos N" como pastillas con ícono dentro del cuerpo (maquetas de Calendario y Avisos).
 * Es la única copia: Calendario la pinta arriba de sus controles (solo teléfono) y Avisos arriba de "Todos / Sin leer".
 * Tocar la vista que ya está elegida no hace nada.
 */
export function CalendarioAvisosTabs({ actual, sinLeer = 0, onElegir }: { actual: VistaCalendarioAvisos; sinLeer?: number; onElegir: (v: VistaCalendarioAvisos) => void }) {
  const c = useColors()
  const segmento = (valor: VistaCalendarioAvisos, label: string, Icono: LucideIcon, cuenta = 0) => {
    const elegido = valor === actual
    const marca = marcaDePastilla(c, elegido)
    return (
      <Pressable
        key={valor}
        onPress={() => { if (!elegido) onElegir(valor) }}
        accessibilityRole="tab"
        accessibilityLabel={cuenta > 0 ? `${label} (${cuenta})` : label}
        accessibilityState={{ selected: elegido }}
        android_ripple={elegido ? undefined : { color: c.border }}
        style={{
          minHeight: ALTO_DE_PASTILLA,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space[2],
          paddingHorizontal: space[4],
          borderRadius: radii.pastilla,
          ...marca.caja,
        }}
      >
        <Icono size={18} color={marca.texto} />
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.filaCompacta, color: marca.texto }}>{label}</Text>
        {cuenta > 0 ? (
          <View style={{ minWidth: 22, height: 22, paddingHorizontal: space[1], borderRadius: radii.pastilla, alignItems: 'center', justifyContent: 'center', backgroundColor: elegido ? c.onElegido : c.text }}>
            <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.etiqueta, color: elegido ? c.elegidoFill : c.surface }}>{cuenta}</Text>
          </View>
        ) : null}
      </Pressable>
    )
  }
  return (
    <View
      testID="vista-calendario-avisos"
      accessibilityRole="tablist"
      accessibilityLabel="Calendario o avisos"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}
    >
      {segmento('calendario', 'Calendario', CalendarDays)}
      {segmento('avisos', 'Avisos', Bell, sinLeer)}
    </View>
  )
}
