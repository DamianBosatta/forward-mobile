import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { Banknote, FileText, Package, SquareCheck, type LucideIcon } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { formatImporte } from '@/core/ui/fw'
import type { EventoCalendario } from '@/libs/api-client/calendario'
import { horaDeEvento, resumenDeEvento, type ClaseDeEvento } from './resumen'
import { PuntoDeEstado } from './PuntoDeEstado'

const ICONO: Record<ClaseDeEvento, LucideIcon> = { tarea: SquareCheck, entrega: Package, cobro: Banknote, empresa: FileText }

/** Un evento en un día de la semana (la web, `TarjetaDeEvento`): ícono, hora y tipo, título, "Para …", importe, depósito y estado. */
export function TarjetaDeEvento({ evento: e, onPress, onLongPress, onReprogramar }: {
  evento: EventoCalendario
  onPress: () => void
  onLongPress?: () => void
  /** La acción del lector de pantalla: lo mismo que arrastrar, sin arrastrar. */
  onReprogramar?: () => void
}) {
  const c = useColors()
  const r = resumenDeEvento(e)
  const hora = horaDeEvento(e)
  const Icono = ICONO[r.clase]
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={500}
      accessibilityActions={onReprogramar ? [{ name: 'reprogramar', label: 'Reprogramar' }] : undefined}
      onAccessibilityAction={onReprogramar ? (ev) => { if (ev.nativeEvent.actionName === 'reprogramar') onReprogramar() } : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${e.titulo}, ${r.estado}`}
      accessibilityHint="Abre el detalle del evento"
      android_ripple={{ color: c.surfaceAlt }}
      style={{ minHeight: 44, backgroundColor: r.cerrada ? c.surfaceAlt : c.surface, borderRadius: radii.fila, padding: space[4], gap: space[1], overflow: 'hidden' }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] + 2 }}>
        <Icono size={16} color={c.textSecondary} />
        <Text style={{ ...typeScale.secundario, ...importe, color: c.textSecondary, flexShrink: 1 }}>{hora ? `${hora} · ${r.tipo}` : r.tipo}</Text>
      </View>
      <Text style={{ ...typeScale.cuerpoDestacado, color: r.tachado ? c.textSecondary : c.text, textDecorationLine: r.tachado ? 'line-through' : 'none' }}>{e.titulo}</Text>
      {r.cliente ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{r.cliente}</Text> : null}
      {r.para ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`Para ${r.para}`}</Text> : null}
      {e.monto != null ? <Text style={{ ...typeScale.secundario, ...importe, color: c.textSecondary }}>{formatImporte(e.monto)}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space[1], marginTop: 2 }}>
        <Text style={{ ...typeScale.etiqueta, color: c.text, backgroundColor: c.surfaceAlt, borderRadius: radii.pastilla, paddingHorizontal: space[2], paddingVertical: 2, overflow: 'hidden' }}>{r.lugar}</Text>
        <PuntoDeEstado tono={r.tono} texto={r.estado} conCheck={r.conCheck} />
      </View>
    </Pressable>
  )
}
