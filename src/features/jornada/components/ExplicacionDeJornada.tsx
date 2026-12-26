import React from 'react'
import { Text, View } from 'react-native'
import { MapPin } from 'lucide-react-native'
import { formatToLocalTime } from '@/core/utils/fecha'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { cierreAutomaticoDe } from '../lib/horario'
import { TEXTOS } from '../textos'

/** What is recorded and until when, for a workday started at `ahora`. */
export const textoDeUbicacion = (ahora: number) =>
  TEXTOS.inicio.explicacion(formatToLocalTime(new Date(cierreAutomaticoDe(ahora)).toISOString(), 'HH:mm'))

/**
 * Qué se guarda y hasta cuándo, y que la ubicación no es obligatoria. Se lee siempre antes de iniciar.
 * `sinRequisito`: the screen already says that the workday is needed to sell and collect.
 */
export function ExplicacionDeJornada({ ahora, sinRequisito }: { ahora: number; sinRequisito?: boolean }) {
  const c = useColors()
  return (
    <>
      <View style={{ flexDirection: 'row', gap: space[3], backgroundColor: c.surface, borderRadius: radii.fila, padding: space[4] }}>
        <MapPin size={24} color={c.accentText} strokeWidth={2} />
        <Text style={[typeScale.cuerpo, { color: c.text, flex: 1 }]}>{textoDeUbicacion(ahora)}</Text>
      </View>
      <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{sinRequisito ? TEXTOS.inicio.noObligatoria : TEXTOS.inicio.condicion}</Text>
    </>
  )
}
