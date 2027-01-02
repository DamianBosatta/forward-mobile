import React from 'react'
import { ActivityIndicator, Text } from 'react-native'
import { typeScale, useColors } from '@/libs/theme'
import { Button, Notice } from '@/core/ui/fw'
import { AvisoSoloWeb } from '@/core/ui/AvisoSoloWeb'
import { mensajeDeConsulta } from '@/core/api/errores'
import type { CajaDelCobro } from '../api/cobros'

/**
 * Dónde entra el efectivo, como `DepositoTrabajoInline` de la web: el depósito de la sesión como texto, sin selector
 * (se cambia en Inicio). Sin su caja abierta lo avisa; si no se pudo saber, lo dice con Reintentar.
 */
export function CajaDelCobroInline({ caja: { nombre, caja } }: { caja: CajaDelCobro }) {
  const c = useColors()
  if (caja.isLoading) return <ActivityIndicator color={c.brandInk} />
  if (caja.error || (!caja.data && caja.fetchStatus === 'paused')) {
    return (
      <>
        <Notice tone="peligro">{mensajeDeConsulta(caja, 'No se pudo saber si la caja está abierta.')}</Notice>
        <Button label="Reintentar" variant="secundario" onPress={() => { void caja.refetch() }} />
      </>
    )
  }
  if (!caja.isSuccess) return null
  return (
    <>
      <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
        Se registra en <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{nombre ?? 'tu depósito'}</Text>
      </Text>
      {caja.data?.abierta ? null : <AvisoSoloWeb accion="abrirCaja" />}
    </>
  )
}
