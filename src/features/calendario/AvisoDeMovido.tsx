import React, { useEffect } from 'react'
import { Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { radii, shadowMd, space, typeScale, useColors, useIsDark } from '@/libs/theme'
import { Button } from '@/core/ui/fw'
import { esSinRespuesta } from '@/core/api/errores'
import { safeHaptics } from '@/core/utils/haptics'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { textoDeMovido, useReprogramar } from './reprogramar'
import type { Movido } from './ReprogramarForm'

const DURA_MS = 8000

/** "Quedó para el vie 25/12 a las 10:00." con "Deshacer": la misma llamada con el día y la hora de antes. */
export function AvisoDeMovido({ movido, onCerrar }: { movido: Movido; onCerrar: () => void }) {
  const c = useColors()
  const sombra = shadowMd[useIsDark() ? 'dark' : 'light']
  const volver = useReprogramar()
  const quieto = volver.isPending
  useEffect(() => {
    if (quieto) return
    const t = setTimeout(onCerrar, DURA_MS)
    return () => clearTimeout(t)
  }, [quieto, onCerrar, volver.error])

  const deshacer = () =>
    volver.mutate(
      { id: movido.id, ...movido.antes, fechaOriginal: movido.fechaOriginal, deshacer: movido.deshacer },
      { onSuccess: onCerrar, onError: () => safeHaptics.notification('error') },
    )

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ backgroundColor: c.surface, borderRadius: radii.fila, padding: space[3], gap: space[2], marginHorizontal: space[4], marginBottom: space[2], ...sombra }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <Check size={20} color={c.text} />
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text, flex: 1 }}>{textoDeMovido(movido.fecha, movido.hora)}</Text>
        <Button label="Deshacer" variant="secundario" disabled={quieto} onPress={deshacer} />
      </View>
      {volver.error ? (
        <Text style={{ ...typeScale.secundario, color: c.text }}>
          {esSinRespuesta(volver.error)
            ? 'No pudimos deshacer. Revisá la conexión y probá de nuevo.'
            : mensajeDelServidor(volver.error, 'No se pudo deshacer.')}
        </Text>
      ) : null}
    </View>
  )
}
