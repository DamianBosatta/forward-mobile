import * as Notifications from 'expo-notifications'
import { logger } from '@/core/utils/logger'
import { formatToLocalTime } from '@/core/utils/fecha'
import { CANAL_AVISOS } from '@/features/notificaciones/push'
import { TEXTOS } from '../textos'
import type { JornadaLocal } from './estadoJornada'
import { recordatorioDe } from './horario'

const ID = 'jornada-recordatorio'

export async function cancelarRecordatorio(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(ID)
  } catch (e) {
    logger.warn('No se pudo cancelar el recordatorio de la jornada', e)
  }
}

/** Deja programado un solo recordatorio para la jornada abierta. Lo dispara el teléfono: no necesita señal ni la app abierta. */
export async function programarRecordatorio(jornada: JornadaLocal, horaRecordatorio: string): Promise<void> {
  const cuando = recordatorioDe(Date.parse(jornada.iniciadaEn), Date.parse(jornada.cierreAutomaticoEl), horaRecordatorio)
  await cancelarRecordatorio()
  if (cuando === null || cuando <= Date.now()) return
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: { title: TEXTOS.recordatorio.titulo, body: TEXTOS.recordatorio.texto(formatToLocalTime(jornada.cierreAutomaticoEl, 'HH:mm')) },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: cuando, channelId: CANAL_AVISOS },
    })
  } catch (e) {
    logger.warn('No se pudo programar el recordatorio de la jornada', e)
  }
}
