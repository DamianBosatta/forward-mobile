import React, { useState } from 'react'
import { ActivityIndicator, Modal, ScrollView, Text, View } from 'react-native'
import { Download, RefreshCw, ShieldCheck } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FONT, maxFontScale, radii, shadowMd, space, typeScale, useColors, useIsDark } from '@/libs/theme'
import { useActualizacionPendiente } from '@/core/updates/useActualizacionPendiente'
import { Button } from './fw/Button'
import { IconoEnCuadro } from './fw/IconoEnCuadro'

export const TITULO_LISTA = 'Hay una actualización'
export const TEXTO_LISTA = 'Es obligatoria para seguir usando la app.'
export const TITULO_DESCARGANDO = 'Descargando actualización'
export const TEXTO_DESCARGANDO = 'No cierres la app. Se reinicia sola al terminar.'
const GARANTIA_LISTA = 'Tu pedido en curso queda guardado. Al volver, seguís donde estabas.'
const GARANTIA_DESCARGANDO = 'Tu pedido en curso queda guardado.'
const NOTA = 'Tarda unos segundos y la app se reinicia sola.'

interface VistaProps {
  fase: 'descargando' | 'lista' | 'reiniciando'
  onActualizar: () => void
}

/** Panel inferior de la actualización obligatoria (maqueta aprobada 14-12): sin cruz ni "después", solo "Actualizar ahora". */
export function ActualizacionObligatoriaVista({ fase, onActualizar }: VistaProps) {
  const c = useColors()
  const sombra = shadowMd[useIsDark() ? 'dark' : 'light']
  const { bottom } = useSafeAreaInsets()
  const bajando = fase === 'descargando'
  const texto = { fontFamily: FONT.semibold, fontWeight: '600' as const }

  return (
    // The Modal sits above the whole app: it takes every touch (the rest stays dimmed and dead) and Android back does nothing.
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => {}}>
      <View testID="actualizacion-obligatoria" style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: c.veil }}>
        <View
          testID="panel-actualizacion"
          role="alertdialog"
          aria-modal
          accessibilityLabel={bajando ? TITULO_DESCARGANDO : TITULO_LISTA}
          // Same column on phone and tablet: full width on a phone, 480 centred at the bottom on a tablet.
          style={{ width: '100%', maxWidth: 480, maxHeight: '90%', backgroundColor: c.surface, borderTopLeftRadius: radii.hoja, borderTopRightRadius: radii.hoja, borderWidth: 1, borderBottomWidth: 0, borderColor: c.border, ...sombra }}
        >
          <ScrollView bounces={false} contentContainerStyle={{ gap: space[4], paddingTop: space[5], paddingHorizontal: space[4], paddingBottom: space[6] + bottom }}>
            <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'flex-start' }}>
              <IconoEnCuadro icono={Download} color={c.accentText} />
              <View style={{ flex: 1, gap: space[1] }}>
                <Text accessibilityRole="header" maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.seccion, fontFamily: FONT.extrabold, fontWeight: '800', color: c.text }}>
                  {bajando ? TITULO_DESCARGANDO : TITULO_LISTA}
                </Text>
                <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, ...texto, color: c.textMuted }}>{bajando ? TEXTO_DESCARGANDO : TEXTO_LISTA}</Text>
              </View>
            </View>

            {bajando ? (
              // expo-updates reports no progress for fetchUpdateAsync, so the bar is indeterminate.
              <View accessibilityRole="progressbar" accessibilityLabel="Descargando la actualización" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                <ActivityIndicator color={c.accentText} />
                <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, ...texto, color: c.textMuted }}>Descargando…</Text>
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'flex-start', backgroundColor: c.bg, borderWidth: 1, borderColor: c.border, borderRadius: radii.fila, paddingVertical: space[3], paddingHorizontal: space[3] }}>
              <ShieldCheck size={20} color={c.accentText} strokeWidth={2} />
              <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, fontFamily: FONT.bold, fontWeight: '700', color: c.text, flex: 1 }}>
                {bajando ? GARANTIA_DESCARGANDO : GARANTIA_LISTA}
              </Text>
            </View>

            <Button
              label={bajando ? 'Descargando…' : fase === 'reiniciando' ? 'Reiniciando…' : 'Actualizar ahora'}
              icon={bajando ? undefined : RefreshCw}
              size="lg"
              onPress={onActualizar}
              disabled={bajando || fase === 'reiniciando'}
              loading={fase === 'reiniciando'}
              testID="actualizar-ahora"
            />
            {bajando ? null : <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.detalleCompacto, ...texto, color: c.textMuted, textAlign: 'center' }}>{NOTA}</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}

/**
 * Actualización obligatoria: cuando hay una versión nueva (se está bajando o ya bajó) aparece este panel pegado abajo,
 * el resto de la app queda atenuado y sin respuesta, y no se puede cerrar. Montado una vez en `app/_layout.tsx`.
 * Sin expo-updates (dev, Expo Go) o con las actualizaciones apagadas el hook no hace nada y no se pinta.
 */
export function ActualizacionObligatoria() {
  const { pendiente, descargando, actualizar } = useActualizacionPendiente()
  const [reiniciando, setReiniciando] = useState(false)
  if (!pendiente && !descargando) return null
  const fase = reiniciando ? 'reiniciando' : pendiente ? 'lista' : 'descargando'
  return <ActualizacionObligatoriaVista fase={fase} onActualizar={() => { setReiniciando(true); actualizar(() => setReiniciando(false)) }} />
}
