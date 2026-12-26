import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { Bell, ChevronRight, Monitor, X } from 'lucide-react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { IconoEnCuadro, StatusChip } from '@/core/ui/fw'
import type { Aviso } from '@/libs/api-client/notificaciones'
import { avisoDeTipo, estiloDeGrupo, grupoDeTipo } from './avisos'
import type { DestinoAviso } from './bandeja'

interface AvisoFilaProps {
  aviso: Pick<Aviso, 'tipo' | 'titulo' | 'mensaje' | 'leida' | 'severidad'>
  destino: DestinoAviso
  cuando: string
  onPress: () => void
  /** Si viene, el aviso lleva una cruz (44 pt) que lo descarta. */
  onDescartar?: () => void
  /**
   * 'fila' (por defecto): con borde (panel del calendario). 'tarjeta': tarjeta sin borde de la bandeja
   * (FWD lote 6): tarjeta `surface` sin borde; el "Sin leer" va escrito, no lo marca el fondo.
   */
  variante?: 'fila' | 'tarjeta'
}

/** Una fila de la bandeja (maqueta de avisos 14-12): título, mensaje, línea "Área · hora · Sin leer" con la gravedad (Aviso / Crítica) y adónde lleva (o que es de la web). */
export function AvisoFila({ aviso, destino, cuando, onPress, onDescartar, variante = 'fila' }: AvisoFilaProps) {
  const c = useColors()
  const tipo = avisoDeTipo(aviso.tipo)
  const Icono = tipo?.Icono ?? Bell
  // El área sale del tipo; un tipo que esta versión no conoce va sin área y con el ícono neutro.
  const area = tipo ? grupoDeTipo(aviso.tipo) : null
  const critico = aviso.severidad === 'Critica'
  const estilo = estiloDeGrupo(c, area)
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={aviso.leida ? aviso.titulo : `${aviso.titulo}, sin leer`}
      android_ripple={{ color: c.surface2 }}
      style={{
        flexDirection: 'row',
        gap: space[3],
        padding: space[4],
        minHeight: 48,
        borderRadius: variante === 'tarjeta' ? radii.tarjetaGrande : radii.tarjeta,
        ...(variante === 'tarjeta' ? null : { borderWidth: 1, borderColor: aviso.leida ? c.border : c.borderStrong }),
        // Crítico: borde izquierdo rojo de 4 (maqueta `.av.crit`); la gravedad también va escrita en la etiqueta.
        ...(critico ? { borderLeftWidth: 4, borderLeftColor: c.danger } : null),
        backgroundColor: variante === 'tarjeta' || aviso.leida ? c.surface : c.surfaceAlt,
        overflow: 'hidden',
      }}
    >
      <IconoEnCuadro icono={Icono} fondo={estilo.fondo} color={estilo.color} />
      <View style={{ flex: 1, minWidth: 0, gap: space[1] }}>
        <Text style={{ ...(aviso.leida ? typeScale.cuerpo : typeScale.cuerpoDestacado), color: c.text }}>{aviso.titulo}</Text>
        <Text style={{ ...typeScale.secundario, color: c.text }}>{aviso.mensaje}</Text>
        {/* Maqueta: "Área · hora" y la gravedad en una línea al pie. Lo no leído: el título en negrita y "Sin leer" escrito, sin pastilla. */}
        {/* "Aviso": todo en una línea (el texto se acorta con "…", la pastilla no baja). "Crítica": puede ir debajo, como en la maqueta. "Sin leer" va dentro del texto, después de la hora. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: critico ? 'wrap' : 'nowrap', columnGap: space[2], rowGap: space[1] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], flexShrink: 1 }}>
            {/* El punto es decorativo: lo que se lee es "Sin leer", escrito. */}
            {!aviso.leida ? <View testID="punto-sin-leer" accessibilityElementsHidden importantForAccessibility="no" style={{ width: 6, height: 6, borderRadius: radii.pastilla, backgroundColor: c.text }} /> : null}
            <Text numberOfLines={critico ? undefined : 1} style={{ ...typeScale.etiqueta, color: c.textSecondary, flexShrink: 1 }}>
              {area ? <Text style={{ color: estilo.color }}>{area}</Text> : null}
              {area ? ' · ' : ''}
              {cuando}
              {!aviso.leida ? <Text style={{ color: c.text }}>{' · Sin leer'}</Text> : null}
            </Text>
          </View>
          {critico ? <StatusChip estado="anulado" label="Crítica" /> : aviso.severidad === 'Aviso' ? <StatusChip estado="porAutorizar" label="Aviso" /> : null}
        </View>
        {destino.tipo === 'ruta' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], minHeight: variante === 'tarjeta' ? space[8] : undefined }}>
            <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>{destino.etiqueta}</Text>
            <ChevronRight size={18} color={c.brandInk} />
          </View>
        ) : null}
        {destino.tipo === 'web' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Monitor size={16} color={c.textSecondary} />
            <Text style={{ ...typeScale.secundario, color: c.textSecondary, flex: 1 }}>{`${destino.etiqueta}: se abre desde la web`}</Text>
          </View>
        ) : null}
      </View>
      {onDescartar ? (
        <Pressable
          onPress={onDescartar}
          accessibilityRole="button"
          accessibilityLabel={`Descartar aviso: ${aviso.titulo}`}
          hitSlop={4}
          android_ripple={{ color: c.surface2, radius: 22 }}
          style={{ width: 44, height: 44, marginTop: -space[2], marginRight: -space[2], alignItems: 'center', justifyContent: 'center', borderRadius: radii.pastilla }}
        >
          <X size={20} color={c.textSecondary} />
        </Pressable>
      ) : null}
    </Pressable>
  )
}
