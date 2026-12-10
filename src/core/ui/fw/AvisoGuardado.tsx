import React from 'react'
import { Text } from 'react-native'
import { typeScale, useColors } from '@/libs/theme'
import { momentoGuardado, textoSinConexion } from './EstadoDePantalla'
import { Notice } from './Notice'
import { useAvisoGlobalALaVista } from './TopBar'

/**
 * La marca de que se está mostrando lo último que guardó el teléfono. Si el aviso global (sin conexión o señal débil) ya está
 * a la vista, alcanza un renglón con la hora: dos avisos naranjas juntos repiten lo mismo y bajan el contenido. Si no, va el
 * aviso entero. El margen lo pone cada pantalla. Sin hora no se inventa ninguna.
 */
export function AvisoGuardado({ guardadoA }: { guardadoA: number | undefined }) {
  const c = useColors()
  const globalALaVista = useAvisoGlobalALaVista()
  if (!globalALaVista) return <Notice tone="advertencia">{textoSinConexion(guardadoA)}</Notice>
  return (
    <Text style={[typeScale.secundario, { color: c.textSecondary }]}>
      {guardadoA ? `Guardado ${momentoGuardado(guardadoA)}` : 'Guardado en el teléfono'}
    </Text>
  )
}
