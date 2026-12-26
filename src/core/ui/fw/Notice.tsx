import React from 'react'
import { Text, View } from 'react-native'
import { CircleAlert, CircleCheck, CircleX, Info, type LucideIcon } from 'lucide-react-native'
import { FONT, radii, space, typeScale, useColors } from '@/libs/theme'

export type NoticeTone = 'info' | 'advertencia' | 'peligro' | 'exito'

// Dirección C: relleno suave del estado; el estado va en el borde y el ícono, y el texto en tinta (`colors.aviso`).
// El estado nunca va solo en el color: lleva ícono y el texto lo dice.
const ICONOS: Record<NoticeTone, LucideIcon> = { info: Info, advertencia: CircleAlert, peligro: CircleX, exito: CircleCheck }

interface NoticeProps {
  tone: NoticeTone
  /** Frase en negrita al principio, opcional. */
  title?: string
  children: string
  testID?: string
}

/** Aviso FWD: relleno suave con borde del estado, ícono 20 y texto 14/700. */
export function Notice({ tone, title, children, testID }: NoticeProps) {
  const colors = useColors()
  const Icono = ICONOS[tone]
  const { fondo, borde, icono, texto: tinta } = colors.aviso[tone]

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole={tone === 'peligro' ? 'alert' : 'text'}
      accessibilityLiveRegion={tone === 'peligro' ? 'assertive' : 'polite'}
      style={{
        flexDirection: 'row',
        gap: space[2],
        paddingVertical: space[3],
        paddingHorizontal: space[4],
        borderRadius: radii.aviso,
        borderWidth: 1,
        borderColor: borde,
        backgroundColor: fondo,
      }}
    >
      <Icono size={20} color={icono} strokeWidth={2.5} />
      <Text style={{ ...typeScale.secundario, fontFamily: FONT.bold, fontWeight: '700', color: tinta, flex: 1 }}>
        {title ? (
          <Text style={{ fontFamily: FONT.extrabold, fontWeight: '800' }}>{`${title} `}</Text>
        ) : null}
        {children}
      </Text>
    </View>
  )
}
