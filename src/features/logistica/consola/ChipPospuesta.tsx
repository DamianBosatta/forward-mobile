import React from 'react'
import { StatusChip } from '@/core/ui/fw'
import { horaDe } from '@/features/ventas/lib/agruparPorDia'

/** "Pasaste 14:35": cuándo se dejó la parada para más tarde (hora argentina). Texto, nunca solo color. */
export function ChipPospuesta({ pospuestaA }: { pospuestaA: number }) {
  return <StatusChip estado="pendiente" label={`Pasaste ${horaDe(new Date(pospuestaA).toISOString())}`} />
}
