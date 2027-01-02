import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ChevronRight } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Notice, StatusChip, chipForEstado, formatImporte } from '@/core/ui/fw'
import { Esqueletos, FILAS_CARGANDO } from '@/core/ui/estados'
import { numeroDeVenta } from '@/features/venta-nueva/lib/ventaGuardada'
import { conservaLoGuardado, mensajeDeConsulta } from '@/core/api/errores'
import { formatToLocalTime } from '@/core/utils/fecha'
import type { useVentas } from '@/libs/api-client/ventas'
import { enPausaSinDatos } from '@/core/network/sinConexion'

/** "Últimas compras" de la ficha: las 3 ventas más recientes del cliente. */
export function ComprasDelCliente({ ventas }: { ventas: ReturnType<typeof useVentas> }) {
  const c = useColors()
  const router = useRouter()
  const ultimas = ventas.data?.items ?? []
  const sinSenal = enPausaSinDatos(ventas)
  const guardadas = conservaLoGuardado(ventas.error, !!ventas.data)
  const tarjeta = { backgroundColor: c.surface, borderRadius: radii.tarjeta, overflow: 'hidden' } as const
  return (
    <View style={{ gap: space[3] }}>
      <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>Últimas compras</Text>
      {ventas.isLoading ? <Esqueletos bloques={FILAS_CARGANDO} /> : null}
      {(ventas.error && !guardadas) || sinSenal ? <Notice tone="peligro">{mensajeDeConsulta(ventas, 'No se pudieron cargar las ventas.')}</Notice> : null}
      {!ventas.isLoading && !sinSenal && (!ventas.error || guardadas) && ultimas.length === 0 ? (
        <View style={[tarjeta, { padding: space[4] }]}>
          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Todavía no tiene ventas.</Text>
        </View>
      ) : null}
      {ultimas.length > 0 ? (
        <View testID="lista-ultimas-ventas" style={tarjeta}>
          {ultimas.map((v) => {
            const chip = chipForEstado('venta', v.estado)
            const tipo = v.tipoOperacion === 1 ? 'Presupuesto' : 'Pedido'
            return (
              <Pressable
                key={v.id}
                accessibilityRole="button"
                accessibilityLabel={`${numeroDeVenta(v) ?? 'Venta'}, ${tipo}, ${formatImporte(v.totalAmount)}`}
                onPress={() => router.push({ pathname: '/(tabs)/ventas/[id]', params: { id: v.id } })}
                android_ripple={{ color: c.surface2 }}
                style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingLeft: space[4], paddingRight: space[3] }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{numeroDeVenta(v) ?? '—'}</Text>
                  <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`${formatToLocalTime(v.fecha, 'EEE d/M')} · ${tipo}`}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: space[1] }}>
                  <Text style={[typeScale.titulo, importe, { color: c.text }]}>{formatImporte(v.totalAmount)}</Text>
                  {chip ? <StatusChip estado={chip.estado} label={chip.label} /> : null}
                </View>
                <ChevronRight testID="venta-chevron" size={20} color={c.textSecondary} />
              </Pressable>
            )
          })}
        </View>
      ) : null}
    </View>
  )
}
