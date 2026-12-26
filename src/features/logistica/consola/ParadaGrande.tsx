import React from 'react'
import { Text, View } from 'react-native'
import { MapPin } from 'lucide-react-native'
import { BORDE_ELEGIDO, fondoElegido, importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { pesoSemibold } from '@/core/ui/fw/tipografia'
import { StatusChip, formatImporte } from '@/core/ui/fw'
import { PressableFx } from '@/core/ui/fw/PressableFx'
import type { ParadaDto } from '@/libs/api-client/types'
import { chipCobro, etiquetaNota, importeParada, totalDelPedido } from './cobroParada'
import { piezasDeParada } from './piezasParada'
import { HorarioDelDia } from './HorarioDelDia'
import type { GrupoDeRuta } from './hojaDeRuta'
import { RemitosDeGrupo, resumenDeGrupo } from './GrupoParadaTarjeta'

interface Props {
  parada: ParadaDto
  numero: number
  total: number
  puedeLlamar: boolean
  notaCargando: boolean
  onLlamar: () => void
  onNota: () => void
  /** Cliente con varios pedidos: un remito por pedido, se habilitan de a uno. */
  grupo?: GrupoDeRuta
  /** "Entregar" del remito habilitado (abre lo mismo que ¡Llegué!). */
  onEntregar?: (paradaId: string) => void
}

/**
 * Lámina chofer-01-viaje: la próxima parada ocupa la pantalla (cliente grande, dirección, piezas y
 * monto) en una tarjeta neutra con línea fina. El resto de las acciones del pedido quedan como atajos de 44 px; las
 * principales (Ir, ¡Llegué!) viven en la barra fija de abajo.
 */
export function ParadaGrande({ parada, numero, total, puedeLlamar, notaCargando, onLlamar, onNota, grupo, onEntregar }: Props) {
  const c = useColors()
  const cobro = importeParada(parada)
  const chip = chipCobro(parada)
  const nota = etiquetaNota(parada)
  const piezas = piezasDeParada(parada)
  return (
    <View
      accessibilityLabel="Próxima parada"
      style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: radii.tarjetaGrande, padding: space[5], gap: space[3] }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], flexWrap: 'wrap' }}>
        {/* La próxima parada es lo que toca ahora: la pastilla lleva la marca de "elegido". */}
        <View style={{ ...fondoElegido(c, true), borderRadius: radii.pastilla, paddingHorizontal: space[4] - BORDE_ELEGIDO, paddingVertical: space[2] - BORDE_ELEGIDO, minHeight: 28, justifyContent: 'center' }}>
          <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>{`Parada ${numero} de ${total}`}</Text>
        </View>
        {grupo ? <StatusChip estado="pendiente" label={resumenDeGrupo(grupo)} /> : null}
        {/* S10: el total de la boleta (con IVA) se ve siempre junto al chip de cobro; "A cobrar" solo suma lo que se cobra en la calle. */}
        {chip ? (
          <View style={{ alignItems: 'flex-end', gap: space[1] }}>
            <StatusChip estado={chip.estado} label={chip.label} />
            <Text maxFontSizeMultiplier={1.3} style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{`Total ${formatImporte(totalDelPedido(parada))}`}</Text>
          </View>
        ) : null}
      </View>
      {/* Los atajos van arriba, bajo la pastilla: con la letra grande la tarjeta es alta y abajo quedaban cortados al pie de la pantalla. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        <Atajo label="Llamar" disabled={!puedeLlamar} onPress={onLlamar} />
        <Atajo label="Nota de entrega" busy={notaCargando} onPress={onNota} />
      </View>
      <View style={{ gap: space[1] }}>
        {/* The address is the delivery point and what the driver navigates by: it leads, large; the client name is the second line. */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2] }}>
          <MapPin size={28} color={c.text} />
          <Text maxFontSizeMultiplier={1.3} style={{ ...typeScale.consolaCifra, color: c.text, flex: 1 }}>{parada.direccion}</Text>
        </View>
        <Text style={{ ...typeScale.consolaTexto, color: c.text }}>{grupo ? `${parada.clienteNombre} · ${grupo.miembros.length} pedidos` : parada.clienteNombre}</Text>
        <HorarioDelDia horario={parada.horarioDelDia} />
        {nota ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`Remito ${nota}`}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <Dato rotulo="Piezas" valor={String(piezas.total)} />
        <Dato rotulo={cobro.aCobrar ? 'A cobrar' : cobro.rotulo} valor={formatImporte(cobro.valor)} crece />
      </View>
      {grupo ? <RemitosDeGrupo grupo={grupo} onEntregar={onEntregar} /> : null}
    </View>
  )
}

function Dato({ rotulo, valor, crece }: { rotulo: string; valor: string; crece?: boolean }) {
  const c = useColors()
  return (
    <View style={{ flex: crece ? 1 : undefined, backgroundColor: c.surfaceAlt, borderRadius: radii.cantidad, paddingVertical: space[3], paddingHorizontal: space[4] }}>
      <Text style={{ ...typeScale.etiqueta, color: c.textSecondary, textTransform: 'uppercase' }}>{rotulo}</Text>
      <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={{ ...typeScale.consolaCifra, ...importe, color: c.text }}>{valor}</Text>
    </View>
  )
}

function Atajo({ label, onPress, disabled, busy }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) {
  const c = useColors()
  const inactivo = disabled || busy
  return (
    <PressableFx
      onPress={inactivo ? undefined : onPress}
      disabled={inactivo}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactivo, busy: !!busy }}
      android_ripple={{ color: c.border }}
      style={{ flexGrow: 1, flexBasis: 120, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[2], borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt, borderWidth: 2, borderColor: c.borderStrong, opacity: inactivo ? 0.5 : 1 }}
    >
      <Text maxFontSizeMultiplier={1.3} style={{ ...typeScale.cuerpoDestacado, color: c.text, textAlign: 'center' }}>{label}</Text>
    </PressableFx>
  )
}
