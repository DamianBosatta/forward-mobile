import React from 'react'
import { Text, View } from 'react-native'
import { mensajeDeConsulta } from '@/core/api/errores'
import { Esqueletos, FILAS_CARGANDO } from '@/core/ui/estados/Esqueletos'
import { formatImporte } from '@/core/ui/fw'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { Notice } from '@/core/ui/fw/Notice'
import { fechaCorta } from '@/core/utils/fecha'
import { useMovimientosDeCliente } from '@/features/cuentas/hooks/useMovimientosDeCliente'
import { descripcionDe, textoVencimiento, type MovimientoConCuenta } from '@/features/cuentas/lib/movimientos'
import { importe, space, typeScale, useColors } from '@/libs/theme'
import { Seccion } from './PiezasDeFicha'

const CUANTOS = 3

export interface UltimosMovimientosProps {
  socioId: string
  cuentas: { cuentaId?: string | null; cuentaNormalId?: string | null }
  /** False cuando la persona no puede ver la cuenta: no se pide ni se muestra nada. */
  enabled: boolean
  onVerTodos: () => void
}

/** Los 3 últimos movimientos de la cuenta de un cliente o proveedor, para su ficha. */
export function UltimosMovimientos({ socioId, cuentas, enabled, onVerTodos }: UltimosMovimientosProps) {
  const c = useColors()
  const { movimientos, cargando, error, enPausa, guardadoA } = useMovimientosDeCliente(socioId, cuentas, 'ambas', enabled)
  if (!enabled) return null

  const falla = enPausa || (!!error && guardadoA == null)
  return (
    <Seccion titulo="Últimos movimientos" accion={{ label: 'Ver todos', onPress: onVerTodos }}>
      {cargando ? <Esqueletos bloques={FILAS_CARGANDO} /> : null}
      {!cargando && falla ? <Notice tone="peligro">{mensajeDeConsulta({ error, fetchStatus: enPausa ? 'paused' : undefined }, 'No se pudieron cargar los movimientos.')}</Notice> : null}
      {guardadoA != null ? <AvisoGuardado guardadoA={guardadoA} /> : null}
      {!cargando && !falla && movimientos.length === 0 ? (
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>No hay movimientos en esta cuenta.</Text>
      ) : null}
      {movimientos.slice(0, CUANTOS).map((m, i) => <Renglon key={m.id} m={m} primero={i === 0} />)}
    </Seccion>
  )
}

function Renglon({ m, primero }: { m: MovimientoConCuenta; primero: boolean }) {
  const c = useColors()
  // Debe suma deuda y haber la baja, igual en clientes y en proveedores.
  const cifra = m.haber > 0 ? `− ${formatImporte(m.haber)}` : `+ ${formatImporte(m.debe)}`
  const detalle = [fechaCorta(m.fecha, 'semanaDiaMes'), textoVencimiento(m.vencimiento)].filter(Boolean).join(' · ')
  return (
    <View
      accessible
      accessibilityLabel={`${descripcionDe(m)}, ${detalle}, ${cifra}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingTop: primero ? 0 : space[3], borderTopWidth: primero ? 0 : 1, borderTopColor: c.border }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{descripcionDe(m)}</Text>
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{detalle}</Text>
      </View>
      <Text style={[typeScale.cuerpoDestacado, importe, { color: c.text }]}>{cifra}</Text>
    </View>
  )
}
