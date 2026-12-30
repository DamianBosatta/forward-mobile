import React, { useRef } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { BottomSheet, Button, Notice } from '@/core/ui/fw'
import { Esqueletos, FORMULARIO_CARGANDO } from '@/core/ui/estados/Esqueletos'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { textoAccionesEnEspera } from '@/core/ui/fw/TopBar'

interface Props {
  titulo: string
  subtitulo?: string
  /** Cerrar por el velo, el atrás o «Cancelar»; quien la usa decide si pregunta antes. */
  onCerrar: () => void
  cargando: boolean
  errorDeCarga: string | null
  onReintentar: () => void
  /** Sin esto no hay pie: la hoja solo muestra opciones o un aviso. */
  onGuardar?: () => Promise<unknown>
  guardando?: boolean
  /** El guardado espera señal: se avisa, no se repite y la hoja se puede cerrar. */
  enPausa?: boolean
  /** Sin señal y sin el detalle: en vez del esqueleto. */
  sinConexion?: boolean
  children: React.ReactNode
}

/** La hoja corta de edición de un socio: título, estados de carga y pie «Cancelar · Guardar». */
export function HojaDeEdicion({ titulo, subtitulo, onCerrar, cargando, errorDeCarga, onReintentar, onGuardar, guardando = false, enPausa = false, sinConexion = false, children }: Props) {
  const c = useColors()
  // `guardando` tarda un render en llegar: el candado frena el segundo toque del mismo instante.
  const enCurso = useRef(false)
  const guardar = async () => {
    if (enCurso.current || !onGuardar) return
    enCurso.current = true
    try {
      await onGuardar()
    } finally {
      enCurso.current = false
    }
  }
  const listo = !cargando && !errorDeCarga

  return (
    <BottomSheet visible onClose={onCerrar} accessibilityLabel={titulo}>
      <View style={{ gap: space[1] }}>
        <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>{titulo}</Text>
        {subtitulo ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{subtitulo}</Text> : null}
      </View>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space[4] }} keyboardShouldPersistTaps="handled">
        {errorDeCarga ? (
          <>
            <Notice tone="peligro">{errorDeCarga}</Notice>
            <Button label="Reintentar" onPress={onReintentar} />
          </>
        ) : sinConexion ? (
          <EstadoDePantalla tipo="sinConexion" titulo="No pudimos cargar los datos" accion={{ label: 'Reintentar', onPress: onReintentar }} />
        ) : cargando ? (
          <Esqueletos bloques={FORMULARIO_CARGANDO} />
        ) : (
          // Mientras se guarda (o espera señal) los campos no se tocan: ese cambio no viajaría.
          <View pointerEvents={guardando || enPausa ? 'none' : 'auto'} style={{ gap: space[4], opacity: enPausa ? 0.55 : 1 }}>{children}</View>
        )}
      </ScrollView>
      {enPausa ? <Notice tone="info">{textoAccionesEnEspera(1)}</Notice> : null}
      {onGuardar ? (
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <Button label={enPausa ? 'Cerrar' : 'Cancelar'} variant="secundario" onPress={onCerrar} disabled={guardando && !enPausa} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Guardar" onPress={() => { void guardar() }} disabled={!listo || enPausa} loading={guardando && !enPausa} />
          </View>
        </View>
      ) : null}
    </BottomSheet>
  )
}
