import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { Check, Copy } from 'lucide-react-native'
import * as Clipboard from 'expo-clipboard'
import { maxFontScale, space, typeScale, useColors } from '@/libs/theme'
import { Button } from './Button'

/** Cuánto dura el "Copiado" antes de volver a "Copiar". */
const MS_CONFIRMACION = 2000

interface Props {
  /** `traceId` del error (ver `traceIdDe`). Sin valor no se dibuja nada. */
  traceId?: string
}

/**
 * Código de soporte de un pedido que falló: la línea "Código: …" (se puede seleccionar) y un botón "Copiar" para pasárselo
 * a soporte, que con él ubica el error en los registros del servidor. Sin `traceId` no dibuja nada.
 */
export function CodigoDeSoporte({ traceId }: Props) {
  const c = useColors()
  const [copiado, setCopiado] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const copiar = useCallback(async () => {
    if (!traceId) return
    try {
      await Clipboard.setStringAsync(traceId)
    } catch {
      return // sin portapapeles no se confirma nada que no pasó
    }
    setCopiado(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopiado(false), MS_CONFIRMACION)
  }, [traceId])

  if (!traceId) return null
  return (
    <View style={{ alignItems: 'center', gap: space[2] }}>
      <Text selectable maxFontSizeMultiplier={maxFontScale} style={[typeScale.secundario, { color: c.textMuted, textAlign: 'center' }]}>
        {`Código: ${traceId}`}
      </Text>
      <Button
        label={copiado ? 'Copiado' : 'Copiar'}
        icon={copiado ? Check : Copy}
        variant="secundario"
        accessibilityLabel={copiado ? 'Código copiado' : 'Copiar el código de soporte'}
        onPress={() => void copiar()}
      />
    </View>
  )
}
