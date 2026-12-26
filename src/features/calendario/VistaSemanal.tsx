import React from 'react'
import { Text, View } from 'react-native'
import { BORDE_ELEGIDO, fondoElegido, radii, space, typeScale, useColors } from '@/libs/theme'
import type { EventoCalendario } from '@/libs/api-client/calendario'
import { cabeceraDeDia, tituloDia, type DiaSemana } from './semana'
import type { MarcaDeEntregas } from './entregas'
import { TarjetaArrastrable, type Arrastre } from './ArrastreSemana'
import type { ViajeDeLaTarea } from './reprogramar'

interface Props {
  dias: DiaSemana[]
  hoy: string
  porDia: Map<string, EventoCalendario[]>
  onAbrir: (e: EventoCalendario) => void
  /** Si llegó la configuración de entregas: qué días no hay entregas y cuáles son feriado. */
  entregas: ((fecha: string) => MarcaDeEntregas) | null
  /** Dónde queda hoy dentro de la lista, para pararla ahí al abrir. */
  onHoyMedido?: (y: number) => void
  arrastre: Arrastre
  onReprogramar: (e: EventoCalendario) => void
  onVerViaje?: (viaje: ViajeDeLaTarea) => void
}

/**
 * La semana de lunes a domingo: un día debajo del otro en toda orientación, como la web en teléfono (`VistaSemanal`).
 * No es grilla de siete columnas: con ~83 dp por día no entran las tarjetas de evento.
 */
export function VistaSemanal({ dias, hoy, porDia, onAbrir, entregas, onHoyMedido, arrastre, onReprogramar, onVerViaje }: Props) {
  const c = useColors()
  return (
    <View accessibilityLabel="Calendario semanal" style={{ gap: space[2] }}>
      {dias.map((d) => {
        const delDia = porDia.get(d.fecha) ?? []
        const marca = entregas?.(d.fecha)
        const esHoy = d.fecha === hoy
        const tinta = esHoy ? c.brandInk : c.text
        const arrastrando = arrastre.levantado
        const esDestino = !!arrastrando && arrastrando.destino === d.fecha && d.fecha >= hoy && d.fecha !== arrastrando.evento.fecha
        const noRecibe = !!arrastrando && d.fecha < hoy
        return (
          <View
            key={d.fecha}
            testID={`dia-${d.fecha}`}
            accessibilityLabel={tituloDia(d.fecha)}
            onLayout={(ev) => {
              const { y, height } = ev.nativeEvent.layout
              arrastre.medirDia(d.fecha, y, height)
              if (esHoy) onHoyMedido?.(y)
            }}
            style={{ backgroundColor: c.surfaceAlt, borderRadius: radii.tile, padding: space[3] - 2, borderWidth: 2, borderColor: esDestino ? c.text : 'transparent', gap: space[2], opacity: noRecibe ? 0.5 : marca?.sinEntregas ? 0.8 : 1 }}
          >
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: space[1] + 2 - BORDE_ELEGIDO, paddingHorizontal: space[2] - BORDE_ELEGIDO, borderRadius: radii.fila, ...fondoElegido(c, esHoy) }}>
              <Text accessibilityRole="header" style={{ ...typeScale.cuerpoDestacado, color: tinta }}>{cabeceraDeDia(d)}</Text>
              {esHoy ? <Text style={{ ...typeScale.etiqueta, color: tinta }}>Hoy</Text> : null}
            </View>
            {/* MB-14: la marca del día va en el cuerpo, con el mismo texto y espaciado que "Sin eventos", no pegada a la cabecera. */}
            {marca?.feriado || marca?.sinEntregas ? (
              <Text style={{ ...typeScale.secundario, color: c.textSecondary, paddingHorizontal: space[2] }}>{marca.feriado ?? 'Sin entregas'}</Text>
            ) : null}
            {delDia.length === 0 ? (
              <Text style={{ ...typeScale.secundario, color: c.textSecondary, paddingHorizontal: space[2] }}>Sin eventos</Text>
            ) : (
              delDia.map((e) => (
                <TarjetaArrastrable
                  key={e.clave}
                  evento={e}
                  arrastre={arrastre}
                  onAbrir={() => onAbrir(e)}
                  onReprogramar={() => onReprogramar(e)}
                  onVerViaje={onVerViaje}
                />
              ))
            )}
          </View>
        )
      })}
    </View>
  )
}
