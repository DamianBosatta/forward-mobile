import React, { useEffect, useState } from 'react'
import { View } from 'react-native'
import { space } from '@/libs/theme'
import { Button } from './Button'
import { Notice } from './Notice'

/**
 * Cuánto queda en espera el botón tras tocarlo: con mala señal se toca muchas veces y cada toque vuelve a pedir lo que falta.
 * Inicio tiene unas 12 lecturas: a un toque cada 5 s son menos de 150 por minuto, bajo el tope de 200 por usuario.
 */
const ESPERA_MS = 5_000

/** Aviso de señal débil, con Reintentar al lado (no adentro: el lector de pantalla lee el aviso como una sola pieza). */
export function AvisoSenalDebil({ onReintentar }: { onReintentar: () => void }) {
  const [enEspera, setEnEspera] = useState(false)
  useEffect(() => {
    if (!enEspera) return
    const t = setTimeout(() => setEnEspera(false), ESPERA_MS)
    return () => clearTimeout(t)
  }, [enEspera])

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
      <View style={{ flex: 1 }}>
        <Notice tone="advertencia">Señal débil, mostrando lo último guardado</Notice>
      </View>
      <Button label="Reintentar" variant="secundario" loading={enEspera} onPress={() => { setEnEspera(true); onReintentar() }} />
    </View>
  )
}
