import React from 'react'
import { Text } from 'react-native'
import { House, Navigation } from 'lucide-react-native'
import { typeScale, useColors } from '@/libs/theme'
import { Button } from '@/core/ui/fw'
import type { SiguienteParada } from './hojaDeRuta'

export const TEXTO_ULTIMA_PARADA = 'Era la última parada. Cerrá el viaje cuando llegues al depósito, así queda guardada la vuelta.'

export interface PropsDePaso {
  /** La próxima parada pendiente; `null` si era la última. */
  siguiente: SiguienteParada
  /** Pasa a la próxima parada y abre la guía. */
  onSiguiente: () => void
  /** Abre la guía al depósito del viaje. Sin esta función no se ofrece volver. */
  onDeposito?: () => void
  onTermine: () => void
}

/** El paso que sigue al cerrar una parada (S1, S2). Google Maps solo se abre al tocar un botón, nunca solo. */
export function PasoSiguiente({ siguiente, onSiguiente, onDeposito, onTermine }: PropsDePaso) {
  const c = useColors()
  if (siguiente) {
    const esEntrega = 'parada' in siguiente
    return (
      <>
        <Button size="xl" icon={Navigation} label={esEntrega ? 'Siguiente entrega' : 'Siguiente parada'} onPress={onSiguiente} />
        <Text style={{ ...typeScale.secundario, color: c.textSecondary, textAlign: 'center' }}>Abre Google Maps con la ruta.</Text>
      </>
    )
  }
  if (!onDeposito) return <Button size="xl" label="Terminé el viaje" onPress={onTermine} />
  return (
    <>
      <Button size="xl" icon={House} label="Volver al depósito" onPress={onDeposito} />
      <Button size="lg" variant="secundario" label="Terminé el viaje" onPress={onTermine} />
    </>
  )
}
