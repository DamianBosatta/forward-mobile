import React from 'react'
import { Text, View } from 'react-native'
import { Star } from 'lucide-react-native'
import { maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { Notice, pesoRegular, pesoSemibold } from '@/core/ui/fw'
import { CampoDeSocio } from '@/features/socios/components/CampoDeSocio'
import { HorarioEntregaEditor } from '@/features/clientes/components/HorarioEntregaEditor'
import type { useAltaDeSocio } from '../hooks/useAltaDeSocio'

type Alta = ReturnType<typeof useAltaDeSocio>

export const AVISO_VARIAS_DIRECCIONES = 'Con el mismo CUIT podés sumar locales o depósitos desde la ficha. La factura sale con la dirección fiscal de ARCA.'

/** Step 2 of the client ("¿Dónde entregamos?"): the first address, which is the main one. */
export function PasoEntrega({ alta }: { alta: Alta }) {
  const c = useColors()
  const { datos, cliente } = alta
  const errores = alta.erroresVisibles('entrega')
  return (
    <View style={{ gap: space[4] }}>
      <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space[1], paddingHorizontal: space[3], minHeight: 28, borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt }}>
        <Star size={14} color={c.accentText} />
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.etiqueta, color: c.accentText }}>Principal</Text>
      </View>
      <CampoDeSocio label="Calle y número" value={datos.direccion} onChangeText={v => alta.cambiarComun('direccion', v)} error={errores.direccion} />
      <CampoDeSocio label="Localidad" help="Para armar el recorrido." maxLength={100} value={datos.localidad} onChangeText={v => alta.cambiarComun('localidad', v)} error={errores.localidad} />
      <CampoDeSocio label="Nombre del local" help="Cómo lo conocen en la calle." maxLength={160} value={datos.nombreFantasia} onChangeText={v => cliente.cambiar('nombreFantasia', v)} error={errores.nombreFantasia} />
      <View style={{ gap: space[2] }}>
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>
          Horario de recepción <Text style={{ ...pesoRegular, color: c.textSecondary }}>(opcional)</Text>
        </Text>
        <HorarioEntregaEditor filas={datos.horario} onChange={v => cliente.cambiar('horario', v)} mostrarErrores={!!alta.erroresVisibles('entrega').horario} />
      </View>
      <Notice tone="info">{AVISO_VARIAS_DIRECCIONES}</Notice>
    </View>
  )
}
