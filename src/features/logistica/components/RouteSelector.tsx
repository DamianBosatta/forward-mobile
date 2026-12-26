import React, { useCallback } from 'react'
import { View, Text } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { MotiView } from 'moti'
import { ChevronRight, MapPin, Truck } from 'lucide-react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { useColors, maxFontScale, radii, space, typeScale } from '@/libs/theme'
import { CHIP_DE_TONO, StatusChip } from '@/core/ui/fw'
import { PressableFx } from '@/core/ui/fw/PressableFx'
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

/** Etiqueta de cada estado en el selector de rutas (exhaustivo por nombre del enum). El color lo pone el StatusChip. */
const ESTADO_SELECTOR = {
  Programada: 'PROGRAMADA',
  Documentada: 'DOCUMENTADA',
  EnCurso: 'EN RUTA',
  Finalizada: 'FINALIZADA',
  Cancelada: 'CANCELADA',
  Rendida: 'RENDIDA',
} satisfies Record<EstadoHojaRutaNombre, string>

export function estatoLabel(estado: number | undefined): string {
  const r = resolverEstadoHojaRuta(estado)
  return r ? ESTADO_SELECTOR[r.nombre] : 'DESCONOCIDO'
}

/** Chip de la fila: tono de la tabla de estados → chip del sistema (nunca la paleta de marca). */
export function chipDeHojaRuta(estado: number | undefined) {
  const r = resolverEstadoHojaRuta(estado)
  return r ? (CHIP_DE_TONO[r.info.tono] ?? 'pendiente') : 'pendiente'
}

/** Etiqueta accesible de la fila: código, cantidad de entregas y estado dicho con palabras. */
export function etiquetaDeFila(codigo: string, entregas: number, estado: number | undefined): string {
  const r = resolverEstadoHojaRuta(estado)
  const dicho = r ? r.info.etiqueta.toLowerCase() : 'estado desconocido'
  return `Hoja de ruta ${codigo}, ${entregas} ${entregas === 1 ? 'entrega' : 'entregas'}, ${dicho}`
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

  return (
    <MotiView
      from={{ opacity: 0, translateX: reducir ? 0 : -space[5] }}
      animate={{ opacity: 1, translateX: 0 }}
      transition={{ delay: reducir ? 0 : Math.min(index, 5) * 80 }}
      style={{ marginBottom: space[3] }}
    >
      <PressableFx
        accessibilityRole="button"
        accessibilityLabel={etiquetaDeFila(item.codigo, stopCount, item.estado)}
        android_ripple={{ color: colors.border }}
        onPress={() => onSelect(item.id)}
        style={{ minHeight: 44, borderRadius: radii.tarjeta, overflow: 'hidden' }}
      >
        <View style={{ padding: 20, borderRadius: radii.tarjeta, backgroundColor: colors.surface }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Truck size={18} color={colors.textSecondary} />
                <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.cuerpoDestacado, color: colors.text }}>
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
              <StatusChip estado={chipDeHojaRuta(item.estado)} label={estatoLabel(item.estado)} />
              <ChevronRight size={20} color={colors.textMuted} />
            </View>
          </View>
        </View>
      </PressableFx>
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
        <Text style={{ ...typeScale.etiqueta, color: colors.textSecondary, letterSpacing: 2 }}>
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
