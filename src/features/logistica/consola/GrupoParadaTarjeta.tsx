import React from 'react'
import { Text, View } from 'react-native'
import { FONT, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, StatusChip } from '@/core/ui/fw'
import { EstadoParada } from '@/libs/api-client/types'
import { horaDe } from '@/features/ventas/lib/agruparPorDia'
import { enEspera } from './agruparParadas'
import type { GrupoDeRuta, ItemPospuesto } from './hojaDeRuta'
import { ChipPospuesta } from './ChipPospuesta'
import { etiquetaNota } from './cobroParada'

/** "0 de 2 cerrados" … "2 de 2 cerrados": el estado de la visita, escrito. */
export function resumenDeGrupo(g: GrupoDeRuta): string {
  return `${g.cerrados} de ${g.miembros.length} cerrados`
}

interface RemitosProps {
  grupo: GrupoDeRuta
  /** Sobre la tarjeta lime de la próxima parada las filas van en velo de tinta; en las listas, sobre la superficie. */
  sobreLime?: boolean
  /** "Entregar" del remito habilitado; sin esto (solo lectura, viaje sin iniciar) la fila no tiene botón. */
  onEntregar?: (paradaId: string) => void
}

/** Un renglón por pedido: "Remito 1 de N · NTE…", con Entregar el habilitado, el resultado el cerrado y "En espera" el resto. */
export function RemitosDeGrupo({ grupo, sobreLime, onEntregar }: RemitosProps) {
  const c = useColors()
  const n = grupo.miembros.length
  const texto = sobreLime ? c.ink : c.text
  const apoyo = sobreLime ? c.ink : c.textSecondary
  return (
    <View style={{ gap: space[2] }}>
      {grupo.miembros.map(({ parada }, i) => {
        const cerrada = parada.estado === EstadoParada.Entregado || parada.estado === EstadoParada.NoEntregado
        const espera = enEspera(grupo, parada.id)
        const numero = etiquetaNota(parada) ?? parada.codigoPedido ?? null
        const titulo = `Remito ${i + 1} de ${n}`
        return (
          <View
            key={parada.id}
            testID={`remito-${parada.id}`}
            style={{
              minHeight: 64,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: space[3],
              paddingVertical: space[3],
              paddingHorizontal: space[4],
              borderRadius: radii.cantidad,
              backgroundColor: sobreLime ? c.veilInk12 : c.surfaceAlt,
              opacity: espera ? 0.8 : 1,
            }}
          >
            <View style={{ flex: 1, gap: space[1] }}>
              <Text style={{ ...typeScale.cuerpoDestacado, fontFamily: FONT.semibold, fontWeight: '600', color: texto }}>{titulo}</Text>
              {numero ? <Text style={{ ...typeScale.secundario, color: apoyo }}>{numero}</Text> : null}
              {parada.estado === EstadoParada.NoEntregado && parada.motivoRechazo ? (
                <Text style={{ ...typeScale.secundario, color: apoyo }}>{`Motivo: ${parada.motivoRechazo}`}</Text>
              ) : null}
              {espera ? <Text style={{ ...typeScale.secundario, color: apoyo }}>Se habilita al cerrar el anterior</Text> : null}
            </View>
            {parada.estado === EstadoParada.Entregado ? <StatusChip estado="entregado" /> : null}
            {parada.estado === EstadoParada.NoEntregado ? <StatusChip estado="porAutorizar" label="No entregado" /> : null}
            {!cerrada && espera ? <StatusChip estado="pendiente" label="En espera" /> : null}
            {!cerrada && !espera && onEntregar ? (
              <View style={{ minWidth: 128 }}>
                <Button label="Entregar" variant="secundario" accessibilityLabel={`Entregar ${titulo.toLowerCase()}`} onPress={() => onEntregar(parada.id)} />
              </View>
            ) : null}
          </View>
        )
      })}
    </View>
  )
}

interface TarjetaProps {
  grupo: GrupoDeRuta
  /** Pospuesta: la hora en que se pasó y "Ir ahora" (del primer remito pendiente). */
  pospuestaA?: number
  onEntregar?: (paradaId: string) => void
  /** "Ir ahora" en un grupo pospuesto. */
  onIrAhora?: () => void
}

/** Un cliente con N pedidos en las listas (Después, Para volver más tarde, Hechas): "Cliente — Dirección — N pedidos". */
export function TarjetaGrupo({ grupo, pospuestaA, onEntregar, onIrAhora }: TarjetaProps) {
  const c = useColors()
  const { parada, numero } = grupo.miembros[0]
  const n = grupo.miembros.length
  const resumen = resumenDeGrupo(grupo)
  return (
    <View
      testID={`grupo-${grupo.clave}`}
      style={{ gap: space[3], paddingVertical: space[3], paddingHorizontal: space[5], backgroundColor: c.surface, borderRadius: radii.fila }}
    >
      <View
        accessible
        accessibilityLabel={`Parada ${numero}: ${parada.clienteNombre}, ${parada.direccion}, ${n} pedidos, ${resumen}${pospuestaA !== undefined ? `, pasaste ${horaDe(new Date(pospuestaA).toISOString())}` : ''}`}
        style={{ gap: space[1] }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] }}>
          <Text style={{ ...typeScale.cuerpoDestacado, color: c.text, flex: 1 }}>{`${numero} · ${parada.direccion}`}</Text>
          <StatusChip estado={grupo.completo ? 'entregado' : 'pendiente'} label={resumen} />
        </View>
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`${parada.clienteNombre} · ${n} pedidos`}</Text>
        {pospuestaA !== undefined ? <ChipPospuesta pospuestaA={pospuestaA} /> : null}
      </View>
      <RemitosDeGrupo grupo={grupo} onEntregar={onEntregar} />
      {onIrAhora ? <Button label="Ir ahora" accessibilityLabel={`Ir ahora a la parada ${numero}: ${parada.direccion}`} onPress={onIrAhora} /> : null}
    </View>
  )
}

/** El primer remito pendiente de un grupo pospuesto: de ahí sale la hora en que se pasó. */
export function pospuestaDelGrupo(grupo: GrupoDeRuta, pospuestas: ItemPospuesto[]): number | undefined {
  const ids = new Set(grupo.miembros.map((m) => m.parada.id))
  return pospuestas.find((i) => 'parada' in i && ids.has(i.parada.id))?.pospuestaA
}
