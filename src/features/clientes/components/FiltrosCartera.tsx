import React from 'react'
import { ScrollView } from 'react-native'
import { space, useColors } from '@/libs/theme'
import { FiltroChip } from '@/core/ui/fw/FiltroChip'
import { useLocalidades } from '@/libs/api-client/socios'
import type { EleccionPorSaldo } from '@/features/socios/hooks/useEleccionPorSaldo'

export interface FiltrosDeCartera {
  /** Solo los de esta localidad. Sin definir = todas. */
  localidad?: string
  /** Solo los clientes con deuda vencida. */
  conDeudaVencida: boolean
  /** Solo los clientes con saldo deudor (pestaña "Me deben" de Cuentas). */
  conDeuda?: boolean
}

export const SIN_FILTROS: FiltrosDeCartera = { conDeudaVencida: false }

/**
 * Filtros de la cartera (lámina Clientes, botón de filtro): deuda vencida y localidad. Los decide el
 * servidor antes de paginar; acá solo se eligen. Sin localidades cargadas (o con un servidor que
 * todavía no las informa) queda solo "Con deuda vencida".
 */
export function FiltrosCartera({
  valor,
  onCambio,
  totalCartera,
  sobre = 'barra',
  deudores,
  porSaldo,
}: {
  valor: FiltrosDeCartera
  onCambio: (f: FiltrosDeCartera) => void
  totalCartera?: number
  /** 'barra' (por defecto): sobre el color de la barra superior; 'pantalla': sobre el fondo. */
  sobre?: 'barra' | 'pantalla'
  /**
   * La vista "Deudores" (los clientes que deben, de `GET /deudas/clientes`). Sin definir no se ofrece (sin permiso de
   * deudas). Activa, los demás filtros no aplican y se esconden: queda "Mi cartera" para volver.
   */
  deudores?: { activo: boolean; onCambio: (activo: boolean) => void }
  /** Orden por saldo, mayor deuda primero. Sin definir no se ofrece (no se ven todos los saldos). */
  porSaldo?: EleccionPorSaldo | null
}) {
  const c = useColors()
  const { data } = useLocalidades()
  const localidades = Array.isArray(data) ? data : []

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel="Filtros de la cartera"
      style={{ flexGrow: 0, backgroundColor: sobre === 'barra' ? c.topBar : c.bg }}
      contentContainerStyle={{ gap: space[2], paddingHorizontal: space[4], paddingBottom: space[3], paddingTop: sobre === 'barra' ? 0 : space[1] }}
    >
      {/* El orden va primero: en un teléfono angosto, más atrás queda cortado fuera de la pantalla. */}
      {porSaldo && !deudores?.activo ? <FiltroChip label="Mayor deuda primero" activo={porSaldo.activo} onPress={() => porSaldo.onCambio(!porSaldo.activo)} /> : null}
      {/* La lista es siempre la cartera del vendedor: la pastilla dice cuántos son, no filtra. */}
      {totalCartera !== undefined || deudores?.activo ? (
        <FiltroChip
          label={totalCartera !== undefined ? `Mi cartera · ${totalCartera}` : 'Mi cartera'}
          activo={!deudores?.activo}
          onPress={() => { onCambio(SIN_FILTROS); deudores?.onCambio(false) }}
        />
      ) : null}
      {deudores ? <FiltroChip label="Deudores" activo={deudores.activo} onPress={() => deudores.onCambio(!deudores.activo)} /> : null}
      {deudores?.activo ? null : <FiltroChip
        label="Con deuda vencida"
        activo={valor.conDeudaVencida}
        onPress={() => onCambio({ ...valor, conDeudaVencida: !valor.conDeudaVencida })}
      />}
      {(deudores?.activo ? [] : localidades).map(localidad => (
        <FiltroChip
          key={localidad}
          label={localidad}
          activo={valor.localidad === localidad}
          onPress={() => onCambio({ ...valor, localidad: valor.localidad === localidad ? undefined : localidad })}
        />
      ))}
    </ScrollView>
  )
}
