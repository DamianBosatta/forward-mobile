import React, { useCallback } from 'react'
import { View, Text, TouchableOpacity } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { MotiView } from 'moti'
import { ChevronRight, MapPin, Truck } from 'lucide-react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { useColors, BRAND, radii, space, typeScale } from '@/libs/theme'
import type { HojaRutaListItemDto } from '@/libs/api-client/types'
import { esEstadoHojaRuta, type EstadoHojaRutaNombre } from '@/core/constants/estados'
import { resolverEstadoHojaRuta } from '@/libs/reglas/estados'

const FlashListCast = FlashList as any

// The driver picker is fed by GET /hojas-ruta (list shape: HojaRutaListItemDto with
// cantidadParadas, no detalles array).
interface RouteSelectorProps {
  routes: HojaRutaListItemDto[]
  onSelect: (id: string) => void
}

/** Etiqueta y color de cada estado en el selector de rutas (exhaustivo por nombre del enum). */
const ESTADO_SELECTOR = {
  Programada: { label: 'PROGRAMADA', color: (_p: string) => BRAND.orange },
  Documentada: { label: 'DOCUMENTADA', color: (_p: string) => BRAND.blue },
  EnCurso: { label: 'EN RUTA', color: (p: string) => p },
  Finalizada: { label: 'FINALIZADA', color: (_p: string) => BRAND.green },
  Cancelada: { label: 'CANCELADA', color: (_p: string) => BRAND.red },
  Rendida: { label: 'RENDIDA', color: (_p: string) => BRAND.green }, // tono 'entregada' de libs/reglas/estados: el mismo verde que Finalizada
} satisfies Record<EstadoHojaRutaNombre, { label: string; color: (primary: string) => string }>

export function estatoLabel(estado: number | undefined): string {
  const r = resolverEstadoHojaRuta(estado)
  return r ? ESTADO_SELECTOR[r.nombre].label : 'DESCONOCIDO'
}

export function estadoColor(estado: number | undefined, primary: string): string {
  const r = resolverEstadoHojaRuta(estado)
  return r ? ESTADO_SELECTOR[r.nombre].color(primary) : BRAND.orange
}

/** "Por hacer" = las que todavía no se cerraron: las finalizadas, rendidas y canceladas se ven en la lista pero no cuentan. */
export function textoDeRutasPorHacer(cantidad: number): string {
  if (cantidad === 0) return 'No tenés rutas por hacer'
  return cantidad === 1 ? 'Tenés 1 ruta por hacer' : `Tenés ${cantidad} rutas por hacer`
}

type Colores = ReturnType<typeof useColors>

/** Fila de un viaje. Memoizada: la lista no la repinta si no cambió su viaje, el color o el callback. */
const FilaRuta = React.memo(function FilaRuta({ item, index, colors, onSelect }: { item: HojaRutaListItemDto; index: number; colors: Colores; onSelect: (id: string) => void }) {
  const reducir = useReducedMotion()
  const stopCount = item.cantidadParadas
  const color = estadoColor(item.estado, colors.primary)

  return (
    <MotiView
      from={{ opacity: 0, translateX: reducir ? 0 : -space[5] }}
      animate={{ opacity: 1, translateX: 0 }}
      transition={{ delay: reducir ? 0 : Math.min(index, 5) * 80 }}
      style={{ marginBottom: space[3] }}
    >
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onSelect(item.id)}
      >
        <View style={{ padding: 20, borderRadius: radii.tarjeta, backgroundColor: colors.surface }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Truck size={18} color={color} />
                <Text style={{ ...typeScale.cuerpoDestacado, color: colors.text }}>
                  {item.codigo}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <MapPin size={14} color={colors.textSecondary} />
                <Text style={{ ...typeScale.secundario, color: colors.textSecondary }}>
                  {`${stopCount} ${stopCount === 1 ? 'entrega' : 'entregas'}`}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{
                backgroundColor: color + '20',
                paddingHorizontal: 10, paddingVertical: 6,
                borderRadius: 10,
                borderWidth: 1, borderColor: color,
              }}>
                <Text style={{ ...typeScale.etiqueta, color }}>
                  {estatoLabel(item.estado)}
                </Text>
              </View>
              <ChevronRight size={20} color={colors.textMuted} />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    </MotiView>
  )
})

/**
 * RouteSelector — displays a list of today's hojas de ruta for the driver to pick from.
 * Rendered only when the driver has more than one route today.
 */
export function RouteSelector({ routes, onSelect }: RouteSelectorProps) {
  const colors = useColors()
  const porHacer = routes.filter((r) => !esEstadoHojaRuta(r.estado, 'Finalizada', 'Rendida', 'Cancelada')).length

  const renderItem = useCallback(({ item, index }: { item: HojaRutaListItemDto; index: number }) => (
    <FilaRuta item={item} index={index} colors={colors} onSelect={onSelect} />
  ), [colors, onSelect])

  return (
    <View style={{ flex: 1 }}>
      <MotiView
        from={{ opacity: 0, translateY: -10 }}
        animate={{ opacity: 1, translateY: 0 }}
        style={{ paddingHorizontal: 20, paddingBottom: 12 }}
      >
        <Text style={{ ...typeScale.etiqueta, color: colors.primary, letterSpacing: 2 }}>
          CONSOLA DEL CHOFER
        </Text>
        <Text style={{ ...typeScale.titulo, color: colors.text }}>
          Seleccioná tu viaje
        </Text>
        <Text style={{ ...typeScale.secundario, color: colors.textSecondary, marginTop: 4 }}>
          {textoDeRutasPorHacer(porHacer)}
        </Text>
      </MotiView>

      <FlashListCast
        data={routes}
        keyExtractor={(item: HojaRutaListItemDto) => item.id}
        estimatedItemSize={100}
        contentContainerStyle={{ padding: 16 }}
        renderItem={renderItem}
      />
    </View>
  )
}
