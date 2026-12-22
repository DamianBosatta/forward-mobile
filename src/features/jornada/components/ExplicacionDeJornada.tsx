import React from 'react'
import { Text, View } from 'react-native'
import { MapPin } from 'lucide-react-native'
import { formatToLocalTime } from '@/core/utils/fecha'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { cierreAutomaticoDe } from '../lib/horario'
import { TEXTOS } from '../textos'

/** Qué se guarda y hasta cuándo, y que la ubicación no es obligatoria. Se lee siempre antes de iniciar. */
export function ExplicacionDeJornada({ ahora }: { ahora: number }) {
  const c = useColors()
  const cierre = formatToLocalTime(new Date(cierreAutomaticoDe(ahora)).toISOString(), 'HH:mm')
  return (
    <>
      <View style={{ flexDirection: 'row', gap: space[3], backgroundColor: c.surface, borderRadius: radii.fila, padding: space[4] }}>
        <MapPin size={24} color={c.accentText} strokeWidth={2} />
        <Text style={[typeScale.cuerpo, { color: c.text, flex: 1 }]}>{TEXTOS.inicio.explicacion(cierre)}</Text>
      </View>
      <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{TEXTOS.inicio.condicion}</Text>
    </>
  )
}
