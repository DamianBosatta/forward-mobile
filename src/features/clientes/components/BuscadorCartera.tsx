import React from 'react'
import { View } from 'react-native'
import { CampoBuscador } from '@/core/ui/fw'
import { radii, space, useColors } from '@/libs/theme'

/** Buscador de la cartera, pegado a la barra superior (láminas Clientes y TabCuentaCorriente). */
export function BuscadorCartera({
  valor,
  onCambio,
  etiqueta = 'Buscar cliente',
  placeholder = 'Buscar dirección, nombre o CUIT',
  sobre = 'barra',
  grande = false,
}: {
  valor: string
  onCambio: (texto: string) => void
  etiqueta?: string
  placeholder?: string
  /** 'barra' (por defecto): pegado a la barra superior; 'pantalla': sobre el fondo (lámina clientes-lista). */
  sobre?: 'barra' | 'pantalla'
  /** El buscador grande de "Elegir cliente" de la venta (52 de alto; lista de Clientes). */
  grande?: boolean
}) {
  const c = useColors()
  return (
    <View style={sobre === 'barra' ? { backgroundColor: c.topBar, paddingHorizontal: space[4], paddingBottom: space[3] } : { paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[2] }}>
      <CampoBuscador
        testID="buscador-cartera"
        value={valor}
        onChangeText={onCambio}
        label={etiqueta}
        placeholder={placeholder}
        style={{ height: grande ? 52 : space[12], borderRadius: radii.campo, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface, paddingHorizontal: space[3] }}
      />
    </View>
  )
}
