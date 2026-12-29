import React from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { conservaLoGuardado } from '@/core/api/errores'
import { Notice } from '@/core/ui/fw'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { FilaActualizacion } from '@/core/ui/FilaActualizacion'
import { useBandejaAvisos } from '@/libs/api-client/notificaciones'
import { HayEnOtrosDepositos } from '@/features/deposito-sesion'
import { AvisoFila } from './AvisoFila'
import { avisosEnOtrosDepositos, esAvisoFiscal, fiscalesSinLeer, SUSTANTIVO_AVISO } from './avisos'
import { cuandoFue, destinoDelAviso } from './bandeja'
import { useAbrirAviso } from './useAbrirAviso'
import { useDescartarAvisos } from './useDescartarAvisos'

/** Los avisos junto al calendario en tablet (lámina TM10): los últimos, con "Marcar leídos". */
export function PanelAvisos() {
  const c = useColors()
  const q = useBandejaAvisos(false)
  const { abrir, marcar } = useAbrirAviso()
  const { uno: descartarUno, descartar } = useDescartarAvisos()
  const guardado = conservaLoGuardado(q.error, !!q.data)
  const avisos = (q.data?.pages[0]?.items ?? []).filter((a) => !esAvisoFiscal(a.tipo))
  const pagina0 = q.data?.pages[0]
  const noLeidas = pagina0 ? Math.max(0, pagina0.noLeidas - fiscalesSinLeer(pagina0)) : 0
  const ahora = Date.now()
  return (
    <View testID="panel-avisos" style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space[4], minHeight: 56 }}>
        <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>{noLeidas > 0 ? `Avisos · ${noLeidas}` : 'Avisos'}</Text>
        <Pressable
          onPress={() => marcar.mutate(undefined)}
          disabled={noLeidas === 0 || marcar.isPending}
          accessibilityRole="button"
          accessibilityLabel="Marcar leídos"
          accessibilityState={{ disabled: noLeidas === 0 || marcar.isPending }}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          {/* MB-26: deshabilitado no baja el contraste (regla del tema): pasa al texto secundario, sin opacidad. */}
          <Text style={{ ...typeScale.cuerpoDestacado, color: noLeidas === 0 ? c.textSecondary : c.brandInk }}>Marcar leídos</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: space[12], gap: space[3] }}>
        <FilaActualizacion />
        {guardado ? <AvisoGuardado guardadoA={q.dataUpdatedAt} /> : null}
        {descartar.isError ? <Notice tone="peligro">No se pudo descartar. Probá de nuevo.</Notice> : null}
        {q.isLoading ? (
          <ActivityIndicator color={c.brand} accessibilityLabel="Cargando los avisos" />
        ) : q.isError && !guardado ? (
          <Notice tone="peligro">No se pudieron cargar los avisos.</Notice>
        ) : avisos.length === 0 ? (
          <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>No tenés avisos.</Text>
        ) : (
          avisos.map((a) => (
            <AvisoFila key={a.id} aviso={a} destino={destinoDelAviso(a.accion)} cuando={cuandoFue(a.fechaCreacion, ahora)} onPress={() => abrir(a)} onDescartar={() => descartarUno(a.id)} />
          ))
        )}
        {!q.isError || guardado ? <HayEnOtrosDepositos depositos={avisosEnOtrosDepositos(pagina0)} que={SUSTANTIVO_AVISO} /> : null}
      </ScrollView>
    </View>
  )
}
