import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ChevronRight } from 'lucide-react-native'
import { importe, space, typeScale, useColors } from '@/libs/theme'
import { conservaLoGuardado, mensajeDeConsulta } from '@/core/api/errores'
import { Notice, StatusChip, chipForEstado, formatImporte } from '@/core/ui/fw'
import { Esqueletos, FILAS_CARGANDO } from '@/core/ui/estados/Esqueletos'
import { numeroDeCompra } from '@/features/compras/lib/numero'
import { diaDeCompraTexto } from '@/features/compras/lib/fecha'
import { Seccion, TituloDeSeccion } from '@/features/socios/components/PiezasDeFicha'
import type { useComprasDelProveedor } from '../hooks/useProveedores'
import { enPausaSinDatos } from '@/core/network/sinConexion'

/** Compras recientes de la ficha del proveedor. La consulta vive en la ficha, que arma con ella la marca de "guardado". */
export function ComprasDelProveedor({ compras }: { compras: ReturnType<typeof useComprasDelProveedor> }) {
  const c = useColors()
  const router = useRouter()
  const guardadas = conservaLoGuardado(compras.error, !!compras.data)
  const ultimas = compras.data?.items ?? []
  const sinSenal = enPausaSinDatos(compras)
  return (
    <View style={{ gap: space[3] }}>
      <TituloDeSeccion>Compras recientes</TituloDeSeccion>
      {compras.isLoading ? <Esqueletos bloques={FILAS_CARGANDO} /> : null}
      {(compras.error && !guardadas) || sinSenal ? <Notice tone="peligro">{mensajeDeConsulta(compras, 'No se pudieron cargar las compras.')}</Notice> : null}
      {!compras.isLoading && !sinSenal && (!compras.error || guardadas) && ultimas.length === 0 ? (
        <Seccion>
          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Todavía no se le compró nada.</Text>
        </Seccion>
      ) : null}
      {ultimas.length > 0 ? (
        <Seccion testID="lista-compras-recientes" sinRelleno>
          {ultimas.map((k, i) => {
            const chip = chipForEstado('compra', k.estado)
            return (
              <Pressable
                key={k.id}
                accessibilityRole="button"
                accessibilityLabel={`Compra ${numeroDeCompra(k)}, ${formatImporte(k.totalAmount)}`}
                onPress={() => router.push({ pathname: '/(tabs)/compras/[id]', params: { id: k.id } })}
                android_ripple={{ color: c.surface2 }}
                style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingLeft: space[4], paddingRight: space[3], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.surface2 }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{`Compra ${numeroDeCompra(k)}`}</Text>
                  <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{diaDeCompraTexto(k.fecha)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: space[1] }}>
                  <Text style={[typeScale.titulo, importe, { color: c.text }]}>{formatImporte(k.totalAmount)}</Text>
                  {chip ? <StatusChip estado={chip.estado} label={chip.label} /> : null}
                </View>
                <ChevronRight testID="compra-chevron" size={20} color={c.textSecondary} />
              </Pressable>
            )
          })}
        </Seccion>
      ) : null}
    </View>
  )
}
