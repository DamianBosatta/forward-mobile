import React from 'react'
import { ScrollView, View } from 'react-native'
import { FormContainer, PieFijo, TopBar, useMenuLeading } from '@/core/ui/fw'
import { space, useColors } from '@/libs/theme'

interface Props {
  titulo: string
  subtitulo?: string
  children: React.ReactNode
  acciones: React.ReactNode
  /** Con `onVolver`, la barra lleva la flecha de atrás; sin él, el menú. */
  onVolver?: () => void
  testID?: string
}

/** Las pantallas completas de la jornada (maqueta, secciones 1 y 3): contenido arriba y las acciones al pie. */
export function PantallaDeJornada({ titulo, subtitulo, children, acciones, onVolver, testID }: Props) {
  const c = useColors()
  const menu = useMenuLeading()
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar logo={!onVolver} title={titulo} subtitle={subtitulo} leading={onVolver ? { kind: 'atras', onPress: onVolver } : menu} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: space[4] }}>
        <FormContainer style={{ gap: space[4] }}>{children}</FormContainer>
      </ScrollView>
      <PieFijo fondo="bg">
        <FormContainer style={{ gap: space[2] }}>{acciones}</FormContainer>
      </PieFijo>
    </View>
  )
}
