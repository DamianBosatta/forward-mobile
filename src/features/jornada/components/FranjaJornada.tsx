import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { BottomSheet, Button, Notice, useInsetInferior } from '@/core/ui/fw'
import { formatToLocalTime } from '@/core/utils/fecha'
import { space, typeScale, useColors } from '@/libs/theme'
import { useIniciarJornada } from '../hooks/useIniciarJornada'
import { useJornada } from '../hooks/useJornada'
import { activarUbicacion, cerrarJornada, revisarUbicacion } from '../lib/acciones'
import { TEXTOS } from '../textos'
import { textoDeUbicacion } from './ExplicacionDeJornada'

/** Cómo está la jornada (maqueta, secciones 2 y 4). Quien no usa jornada no ve nada. */
export function FranjaJornada() {
  const { usuarioId, ahora, jornada, falta, fallaGps } = useJornada()
  const { iniciar, iniciando } = useIniciarJornada()
  if (usuarioId && jornada) {
    if (!jornada.conUbicacion) {
      const { titulo, texto, accion } = TEXTOS.sinUbicacion
      const detalle = TEXTOS.sinUbicacion.siLaActivas(formatToLocalTime(jornada.cierreAutomaticoEl, 'HH:mm'))
      return <ConAccion titulo={titulo} texto={texto} detalle={detalle} accion={accion} onPress={() => void activarUbicacion(usuarioId)} />
    }
    if (fallaGps) {
      const { titulo, texto, accion } = TEXTOS.fallaGps
      return <ConAccion titulo={titulo} texto={texto} accion={accion} onPress={() => void revisarUbicacion(usuarioId)} />
    }
    return (
      <Notice tone="info" title={TEXTOS.enCurso.titulo} testID="jornada-en-curso">
        {TEXTOS.enCurso.texto(formatToLocalTime(jornada.iniciadaEn, 'HH:mm'))}
      </Notice>
    )
  }
  if (!falta) return null
  return (
    <View style={{ gap: space[2] }}>
      <Notice tone="info">{TEXTOS.exigida.texto}</Notice>
      <Detalle texto={`${textoDeUbicacion(ahora)} ${TEXTOS.inicio.noObligatoria}`} />
      <Button label={TEXTOS.inicio.iniciar} loading={iniciando} onPress={() => void iniciar()} />
    </View>
  )
}

/** What the location is used for, read before the button that leads to the permission. */
function Detalle({ texto }: { texto: string }) {
  const c = useColors()
  return <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{texto}</Text>
}

function ConAccion({ titulo, texto, detalle, accion, onPress }: { titulo: string; texto: string; detalle?: string; accion: string; onPress: () => void }) {
  return (
    <View style={{ gap: space[2] }}>
      <Notice tone="advertencia" title={titulo}>{texto}</Notice>
      {detalle ? <Detalle texto={detalle} /> : null}
      <Button variant="secundario" label={accion} onPress={onPress} />
    </View>
  )
}

/** "Cerrar jornada" y su confirmación. Solo con una jornada abierta. */
export function BotonCerrarJornada() {
  const c = useColors()
  const { usuarioId, jornada } = useJornada()
  // Por jornada: si se cierra sola con la pregunta abierta, no reaparece con la siguiente.
  const [preguntando, setPreguntando] = useState<string | null>(null)
  if (!usuarioId || !jornada) return null
  const { titulo, texto, confirmar, seguir } = TEXTOS.cierre
  const cancelar = () => setPreguntando(null)
  return (
    <>
      <Button variant="secundario" label={TEXTOS.enCurso.cerrar} onPress={() => setPreguntando(jornada.id)} testID="cerrar-jornada" />
      <BottomSheet visible={preguntando === jornada.id} onClose={cancelar} accessibilityLabel={titulo}>
        <View style={{ gap: space[1] }}>
          <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>{titulo}</Text>
          <Text style={[typeScale.cuerpo, { color: c.textSecondary }]}>{texto}</Text>
        </View>
        <View style={{ gap: space[2] }}>
          <Button label={confirmar} onPress={() => { cancelar(); void cerrarJornada(usuarioId) }} testID="confirmar-cerrar-jornada" />
          <Button variant="secundario" label={seguir} onPress={cancelar} />
        </View>
      </BottomSheet>
    </>
  )
}

/** La franja y el cierre al pie, para los inicios que no son "Mi día" (quien además maneja, gestiona o prepara). */
export function JornadaAlPie() {
  const c = useColors()
  const inferior = useInsetInferior()
  const { jornada, falta } = useJornada()
  if (!jornada && !falta) return null
  return (
    <View testID="jornada-al-pie" style={{ backgroundColor: c.bg, padding: space[4], paddingBottom: space[4] + inferior, gap: space[2] }}>
      <FranjaJornada />
      <BotonCerrarJornada />
    </View>
  )
}
