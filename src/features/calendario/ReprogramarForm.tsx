import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { Button, Field, Notice, enmascararHora } from '@/core/ui/fw'
import { esSinRespuesta } from '@/core/api/errores'
import { safeHaptics } from '@/core/utils/haptics'
import { useEventoCalendario, type EventoCalendario } from '@/libs/api-client/calendario'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { Cuerpo } from './Cuerpo'
import { esHoraValida } from './presentacion'
import { horaDeEvento } from './resumen'
import { SelectorDia } from './SelectorDia'
import {
  avisoDeRepeticion, diaEnPalabras, ocurrenciaDe, subtituloDe, useReprogramar, viajeDelError,
  type ViajeDeLaTarea,
} from './reprogramar'

export interface Movido {
  id: string
  fecha: string
  hora: string
  antes: { fecha: string; hora: string }
  fechaOriginal: string
  deshacer: string
}

interface Props {
  evento: EventoCalendario
  /** Hoy en Argentina: no se reprograma a un día pasado. */
  hoy: string
  onCancelar: () => void
  onListo: (movido: Movido) => void
  /** Sin él (sin permiso de viajes), el viaje solo se nombra en el mensaje. */
  onVerViaje?: (viaje: ViajeDeLaTarea) => void
  /** El día donde se soltó la tarjeta: solo queda confirmar la hora. */
  destino?: string
}

/** "Reprogramar": nueva fecha, hora opcional y motivo. Con `destino` es la hoja que sigue a un arrastre. */
export function ReprogramarForm({ evento, hoy, onCancelar, onListo, onVerViaje, destino }: Props) {
  const c = useColors()
  const detalle = useEventoCalendario(evento.origenId)
  const mover = useReprogramar()
  const [fecha, setFecha] = useState(destino ?? (evento.fecha < hoy ? hoy : evento.fecha))
  const [hora, setHora] = useState(horaDeEvento(evento))
  const [motivo, setMotivo] = useState('')
  const horaValida = esHoraValida(hora)
  const viaje = mover.error ? viajeDelError(mover.error) : null
  const sinSenal = !!mover.error && esSinRespuesta(mover.error)

  const enviar = () => {
    const antes = { fecha: evento.fecha, hora: horaDeEvento(evento) }
    const fechaOriginal = ocurrenciaDe(evento)
    mover.mutate(
      { id: evento.origenId, fecha, hora, fechaOriginal, ...(motivo.trim() ? { motivo: motivo.trim() } : {}) },
      {
        onSuccess: ({ deshacer }) => {
          safeHaptics.notification('success')
          onListo({ id: evento.origenId, fecha, hora, antes, fechaOriginal, deshacer })
        },
        onError: () => safeHaptics.notification('error'),
      },
    )
  }

  return (
    <Cuerpo
      cabecera={(
        <View style={{ gap: space[1] }}>
          <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>
            {destino ? `Mover «${evento.titulo}»` : evento.titulo}
          </Text>
          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
            {destino ? (
              <>
                {`Del ${diaEnPalabras(evento.fecha)} al `}
                <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{diaEnPalabras(destino)}</Text>
              </>
            ) : subtituloDe(evento)}
          </Text>
        </View>
      )}
      pie={(
        <>
          {mover.error ? (
            <Notice tone="peligro">
              {sinSenal
                ? 'No pudimos moverla. Revisá la conexión y probá de nuevo.'
                : mensajeDelServidor(mover.error, 'No se pudo reprogramar.')}
            </Notice>
          ) : null}
          {viaje ? (
            <>
              {onVerViaje ? <Button label="Ver el viaje" onPress={() => onVerViaje(viaje)} /> : null}
              <Button label="Cerrar" variant="secundario" onPress={onCancelar} />
            </>
          ) : (
            <>
              <Button
                label={mover.isPending ? 'Moviendo…' : sinSenal ? 'Reintentar' : destino ? 'Mover' : 'Reprogramar'}
                disabled={!horaValida || mover.isPending}
                onPress={enviar}
              />
              <Button label="Cancelar" variant="secundario" disabled={mover.isPending} onPress={onCancelar} />
            </>
          )}
        </>
      )}
    >
      {destino ? null : <SelectorDia fecha={fecha} onCambiar={(f) => setFecha(f < hoy ? hoy : f)} etiqueta="Nueva fecha" nota="" />}
      <View style={{ gap: space[1] }}>
        <Field
          label={destino ? 'Hora' : 'Hora (opcional)'}
          value={hora}
          onChangeText={(t) => setHora(enmascararHora(t))}
          placeholder="09:30"
          keyboardType="number-pad"
          maxLength={5}
          error={horaValida ? undefined : 'Escribí la hora como 09:30.'}
        />
        {hora ? (
          <Button label="Quitar hora" variant="secundario" onPress={() => setHora('')} />
        ) : (
          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Todo el día</Text>
        )}
      </View>
      {destino ? null : <Field label="Motivo (opcional)" value={motivo} onChangeText={setMotivo} maxLength={200} />}
      {detalle.data?.recurrencia ? (
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{avisoDeRepeticion(detalle.data.recurrencia)}</Text>
      ) : null}
    </Cuerpo>
  )
}
