import React from 'react'
import { View } from 'react-native'
import { CampoBuscador } from '@/core/ui/fw'
import { radii, space, useColors } from '@/libs/theme'

interface Props {
  value: string
  onChangeText: (texto: string) => void
}

/** Buscador por código o nombre bajo la barra superior (láminas ModCatalogo y ModStock). */
export function CampoBusqueda({ value, onChangeText }: Props) {
  const c = useColors()
  return (
    <View style={{ backgroundColor: c.topBar, paddingHorizontal: space[4], paddingBottom: space[3], gap: space[3] }}>
      <CampoBuscador
        value={value}
        onChangeText={onChangeText}
        label="Buscar por código o nombre"
        placeholder="Buscar por código o nombre"
        autoCapitalize="none"
        style={{ height: space[12], borderRadius: radii.campo, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface, paddingHorizontal: space[3] }}
      />
    </View>
  )
}
