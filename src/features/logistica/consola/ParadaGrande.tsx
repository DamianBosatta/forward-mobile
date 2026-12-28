import React from 'react'
import { Text, View } from 'react-native'
import { MapPin, Package } from 'lucide-react-native'
import { importe, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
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
 * Aspecto neutro, chofer: la próxima parada es un bloque verde con lo que el chofer mira de un vistazo (dirección,
 * cliente y piezas); debajo quedan los atajos, las etiquetas cortas y el importe. "Parada N de M", Ir y ¡Llegué!
 * viven en el panel fijo de abajo.
 */
export function ParadaGrande({ parada, puedeLlamar, notaCargando, onLlamar, onNota, grupo, onEntregar }: Props) {
  const c = useColors()
  const cobro = importeParada(parada)
  const chip = chipCobro(parada)
  const nota = etiquetaNota(parada)
  const piezas = piezasDeParada(parada)
  return (
    <View accessibilityLabel="Próxima parada" style={{ gap: space[3] }}>
      {/* The address is the delivery point and what the driver navigates by: it leads, large; the client name is the second line. */}
      <View testID="parada-destino" style={{ backgroundColor: c.hechoFill, borderRadius: radii.tarjetaPlana, padding: space[4], gap: space[2] }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2] }}>
          <MapPin size={28} color={c.onHecho} />
          <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.consolaCifra, color: c.onHecho, flex: 1 }}>{parada.direccion}</Text>
        </View>
        <Text style={{ ...typeScale.consolaTexto, color: c.onHecho }}>{grupo ? `${parada.clienteNombre} · ${grupo.miembros.length} pedidos` : parada.clienteNombre}</Text>
        <HorarioDelDia horario={parada.horarioDelDia} color={c.onHecho} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Package size={24} color={c.onHecho} />
          <Text style={{ ...typeScale.consolaTexto, ...importe, color: c.onHecho }}>{`Piezas ${piezas.total}`}</Text>
        </View>
      </View>
      {/* Los atajos van justo debajo del destino: con la letra grande la parada es alta y abajo quedaban cortados. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        <Atajo label="Llamar" disabled={!puedeLlamar} onPress={onLlamar} />
        <Atajo label="Nota de entrega" busy={notaCargando} onPress={onNota} />
      </View>
      {grupo || chip || nota ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] }}>
          {grupo ? <StatusChip estado="pendiente" label={resumenDeGrupo(grupo)} /> : null}
          {chip ? <StatusChip estado={chip.estado} label={chip.label} /> : null}
          {/* S10: el total de la boleta (con IVA) se ve siempre junto al chip de cobro; "A cobrar" solo suma lo que se cobra en la calle. */}
          {chip ? <Etiqueta texto={`Total ${formatImporte(totalDelPedido(parada))}`} /> : null}
          {nota ? <Etiqueta texto={`Remito ${nota}`} /> : null}
        </View>
      ) : null}
      <View>
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{cobro.aCobrar ? 'A cobrar' : cobro.rotulo}</Text>
        <Text maxFontSizeMultiplier={maxFontScale} numberOfLines={1} adjustsFontSizeToFit style={{ ...typeScale.numeroProtagonista, ...importe, color: c.text }}>{formatImporte(cobro.valor)}</Text>
      </View>
      {grupo ? <RemitosDeGrupo grupo={grupo} onEntregar={onEntregar} /> : null}
    </View>
  )
}

/** Dato corto: etiqueta neutra, sin el "Estado:" de StatusChip porque no es un estado. */
function Etiqueta({ texto }: { texto: string }) {
  const c = useColors()
  return (
    <View style={{ backgroundColor: c.surfaceAlt, borderRadius: radii.estado, paddingHorizontal: space[3], paddingVertical: space[1] }}>
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.filaCompacta, ...importe, color: c.text }}>{texto}</Text>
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
      style={{ flexGrow: 1, flexBasis: 120, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[2], borderRadius: radii.botonRecto, backgroundColor: c.surfaceAlt, opacity: inactivo ? 0.5 : 1 }}
    >
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.cuerpoDestacado, color: c.text, textAlign: 'center' }}>{label}</Text>
    </PressableFx>
  )
}
