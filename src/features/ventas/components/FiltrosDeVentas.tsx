import React, { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { SlidersHorizontal } from 'lucide-react-native'
import { BottomSheet, Button, Field } from '@/core/ui/fw'
import { FiltroChip } from '@/core/ui/fw/FiltroChip'
import { PressableFx } from '@/core/ui/fw/PressableFx'
import { BORDE_ELEGIDO, fondoElegido, importe as cifras, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { ESTADO_POR_DEFECTO, PERIODO_POR_DEFECTO, type FiltroEstado, type PeriodoVentas } from '../hooks/useVentasListaNueva'

const PERIODOS: { value: PeriodoVentas; label: string }[] = [
  { value: 'hoy', label: 'Hoy' },
  { value: '7d', label: '7 días' },
  { value: '30d', label: '30 días' },
  { value: 'todo', label: 'Todo' },
]
const ESTADOS: { value: FiltroEstado; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'Pendiente', label: 'Pendiente' },
  { value: 'PendienteAutorizacion', label: 'Por autorizar' },
  { value: 'Confirmada', label: 'Confirmado' },
  { value: 'EnRuta', label: 'En ruta' },
  { value: 'Entregada', label: 'Entregado' },
  { value: 'Anulada', label: 'Anulado' },
]

/** Cuántos filtros de la hoja (estado y período) se apartan de lo que muestra la lista al abrirla. La búsqueda tiene su propio campo. */
export function filtrosActivos(estado: FiltroEstado, periodo: PeriodoVentas): number {
  return (estado !== ESTADO_POR_DEFECTO ? 1 : 0) + (periodo !== PERIODO_POR_DEFECTO ? 1 : 0)
}

interface Props {
  busqueda: string
  onBusqueda: (v: string) => void
  estado: FiltroEstado
  onEstado: (e: FiltroEstado) => void
  periodo: PeriodoVentas
  onPeriodo: (p: PeriodoVentas) => void
  /** Pedidos por autorizar: se muestra junto al estado "Por autorizar". */
  porAutorizar?: number | null
}

/**
 * MV-08: la lista de ventas gasta una sola fila en filtros: el buscador y "Filtros (n)". El período y el
 * estado viven en una hoja inferior (diálogo en tablet). Los chips filtran al tocarlos, igual que antes;
 * "Aplicar" cierra la hoja y "Limpiar" vuelve a lo que muestra la lista al abrirla.
 */
export function FiltrosDeVentas({ busqueda, onBusqueda, estado, onEstado, periodo, onPeriodo, porAutorizar = null }: Props) {
  const c = useColors()
  const [abierta, setAbierta] = useState(false)
  const activos = filtrosActivos(estado, periodo)
  const etiqueta = activos > 0 ? `Filtros (${activos})` : 'Filtros'
  const hayAlgo = activos > 0

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space[2] }}>
        <View style={{ flex: 1 }}>
          <Field label="Buscar" placeholder="Cliente o número" value={busqueda} onChangeText={onBusqueda} autoCorrect={false} />
        </View>
        <PressableFx
          accessibilityRole="button"
          accessibilityLabel={activos > 0 ? `Filtros, ${activos === 1 ? '1 activo' : `${activos} activos`}` : 'Filtros'}
          accessibilityHint="Abre el período y el estado"
          onPress={() => setAbierta(true)}
          android_ripple={{ color: c.surfaceAlt }}
          style={{ height: 56, minWidth: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], paddingHorizontal: space[4] - BORDE_ELEGIDO, borderRadius: radii.fila, ...fondoElegido(c, hayAlgo, c.surface2) }}
        >
          <SlidersHorizontal size={18} color={hayAlgo ? c.brandInk : c.text} />
          <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.etiquetaChip, { color: hayAlgo ? c.brandInk : c.text }]}>{etiqueta}</Text>
        </PressableFx>
      </View>

      <BottomSheet visible={abierta} onClose={() => setAbierta(false)} accessibilityLabel="Filtros de ventas">
        <Text accessibilityRole="header" style={[typeScale.titulo, { color: c.text }]}>Filtros</Text>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space[4], paddingBottom: space[2] }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: space[2] }}>
            <Text style={[typeScale.secundario, { color: c.textMuted }]}>Período</Text>
            <View accessibilityLabel="Período" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {PERIODOS.map((p) => <FiltroChip key={p.value} label={p.label} activo={p.value === periodo} onPress={() => onPeriodo(p.value)} />)}
            </View>
          </View>
          <View style={{ gap: space[2] }}>
            <Text style={[typeScale.secundario, { color: c.textMuted }]}>Estado</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Estado" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {ESTADOS.map((e) => {
                const sel = e.value === estado
                return (
                  <PressableFx
                    key={e.value}
                    accessibilityRole="radio"
                    accessibilityLabel={e.label}
                    accessibilityState={{ selected: sel }}
                    onPress={() => onEstado(e.value)}
                    android_ripple={{ color: c.surfaceAlt }}
                    style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space[2], justifyContent: 'center', paddingHorizontal: space[4] - BORDE_ELEGIDO, borderRadius: radii.pastilla, ...fondoElegido(c, sel, c.surface2) }}
                  >
                    <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.etiquetaChip, { color: sel ? c.brandInk : c.text }]}>{e.label}</Text>
                    {e.value === 'PendienteAutorizacion' && porAutorizar ? (
                      <View style={{ minWidth: 20, height: 20, paddingHorizontal: space[1], borderRadius: radii.pastilla, alignItems: 'center', justifyContent: 'center', backgroundColor: c.warning }}>
                        <Text style={[typeScale.etiquetaChip, cifras, { color: c.onState }]}>{porAutorizar}</Text>
                      </View>
                    ) : null}
                  </PressableFx>
                )
              })}
            </View>
          </View>
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <Button label="Limpiar" variant="secundario" disabled={!hayAlgo} onPress={() => { onEstado(ESTADO_POR_DEFECTO); onPeriodo(PERIODO_POR_DEFECTO) }} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Aplicar" onPress={() => setAbierta(false)} />
          </View>
        </View>
      </BottomSheet>
    </>
  )
}
