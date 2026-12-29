import React from 'react'
import { Text, View, type TextStyle, type ViewStyle } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { importe, maxFontScale, radii, space, typeScale, useColors, type ForwardColors } from '@/libs/theme'
import { marcaDeHecho } from './marcaDeHecho'

/** `neutra`: dato suelto. `atencion`: algo para mirar. `marca`: rasgo destacado. `hecho`: velo sobre una tarjeta de "ya hecho". */
export type TonoEtiqueta = 'neutra' | 'atencion' | 'marca' | 'hecho'

/** `tarjeta`: cabecera de una tarjeta, admite ícono. `compacta`: bajo un renglón de una lista. `dato`: cifra o comprobante, con cifras tabulares. */
export type VarianteEtiqueta = 'tarjeta' | 'compacta' | 'dato'

const VARIANTES: Record<VarianteEtiqueta, { caja: ViewStyle; texto: TextStyle }> = {
  tarjeta: {
    caja: { flexDirection: 'row', alignItems: 'center', gap: space[1], height: 28, borderRadius: radii.pastilla, paddingHorizontal: space[3] },
    texto: typeScale.etiquetaChip,
  },
  compacta: {
    caja: { alignSelf: 'flex-start', paddingHorizontal: space[2], paddingVertical: 2, borderRadius: radii.pastilla },
    texto: typeScale.etiqueta,
  },
  dato: {
    caja: { borderRadius: radii.estado, paddingHorizontal: space[3], paddingVertical: space[1] },
    texto: { ...typeScale.filaCompacta, ...importe },
  },
}

function coloresDeTono(c: ForwardColors, tono: TonoEtiqueta) {
  switch (tono) {
    case 'neutra':
      return { fondo: c.surfaceAlt, tinta: c.text }
    case 'atencion':
      return { fondo: c.warning, tinta: c.onState }
    case 'marca':
      return { fondo: c.brandSoft, tinta: c.brandInk }
    case 'hecho':
      // Sobre la tarjeta de "hecho" la etiqueta va sobre un velo, que se lee en los dos temas.
      return { fondo: c.veilInk12, tinta: marcaDeHecho(c).tinta }
  }
}

interface EtiquetaProps {
  texto: string
  variante: VarianteEtiqueta
  tono?: TonoEtiqueta
  icono?: LucideIcon
}

/** Dato corto que no se toca. No es un estado (para eso está StatusChip): no se anuncia como "Estado: …", y lo que dice va siempre escrito. */
export function Etiqueta({ texto, variante, tono = 'neutra', icono: Icono }: EtiquetaProps) {
  const c = useColors()
  const { fondo, tinta } = coloresDeTono(c, tono)
  const forma = VARIANTES[variante]
  return (
    <View style={{ ...forma.caja, backgroundColor: fondo }}>
      {Icono ? <Icono size={14} color={tinta} strokeWidth={2.5} /> : null}
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...forma.texto, color: tinta }}>{texto}</Text>
    </View>
  )
}
