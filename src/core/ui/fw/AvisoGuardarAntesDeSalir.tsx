import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { Save } from 'lucide-react-native'
import {
  ERROR_AL_DESCARTAR_BORRADOR,
  ERROR_AL_GUARDAR_BORRADOR,
  MENSAJE_GUARDAR_ANTES_DE_SALIR,
  TITULO_GUARDAR_ANTES_DE_SALIR,
  registrarAnfitrionDeAviso,
  type PedidoDeAviso,
  type ResumenDeBorrador,
} from '@/core/borradores/salidaConTrabajo'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { BottomSheet } from './BottomSheet'
import { Button } from './Button'
import { formatImporte } from './formatImporte'
import { IconoEnCuadro } from './IconoEnCuadro'
import { Notice } from './Notice'

interface Abierto { pedido: PedidoDeAviso; resumen?: ResumenDeBorrador }

function TarjetaDeResumen({ resumen }: { resumen: ResumenDeBorrador }) {
  const c = useColors()
  const { etiqueta, principal, detalle, monto } = resumen
  const hayFila = !!detalle || monto !== undefined
  return (
    <View testID="aviso-salida-resumen" style={{ backgroundColor: c.surfaceAlt, borderRadius: radii.tarjetaPlana, paddingVertical: space[3], paddingHorizontal: space[4], gap: space[2] }}>
      <Text style={{ ...typeScale.etiqueta, color: c.textMuted, textTransform: 'uppercase' }}>{etiqueta}</Text>
      {principal ? <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{principal}</Text> : null}
      {hayFila ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[3] }}>
          <Text style={{ ...typeScale.secundario, color: c.textMuted, flexShrink: 1 }}>{detalle ?? ''}</Text>
          {monto !== undefined ? <Text style={{ ...typeScale.titulo, ...importe, color: c.text }}>{formatImporte(monto)}</Text> : null}
        </View>
      ) : null}
    </View>
  )
}

/**
 * La hoja de «¿Querés guardar antes de salir?» que se muestra en lugar de un aviso de `avisar()`. Se monta una sola vez en
 * `app/_layout.tsx`; `preguntarGuardarAntesDeSalir` le pasa cada pedido y espera lo que la persona elija.
 */
export function AvisoGuardarAntesDeSalirHost() {
  const c = useColors()
  const [abierto, setAbierto] = useState<Abierto | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const actual = useRef<Abierto | null>(null)
  actual.current = abierto

  useEffect(() => registrarAnfitrionDeAviso((pedido) => {
    // Ya hay un aviso abierto: el segundo no se apila, se resuelve como «Seguir editando».
    if (actual.current) { pedido.resolver(false); return }
    let resumen: ResumenDeBorrador | undefined
    try { resumen = pedido.acciones.resumen?.() } catch { resumen = undefined }
    setError(null)
    setOcupado(false)
    setAbierto({ pedido, resumen })
  }), [])

  const cerrar = useCallback((sale: boolean) => {
    const a = actual.current
    if (!a) return
    actual.current = null
    setAbierto(null)
    setOcupado(false)
    a.pedido.resolver(sale)
  }, [])

  const correr = async (hacer: () => Promise<void> | void, falla: string) => {
    if (ocupado) return
    setOcupado(true)
    setError(null)
    try {
      await hacer()
      cerrar(true)
    } catch {
      setError(falla)
      setOcupado(false)
    }
  }

  const resumen = abierto?.resumen
  const acciones = abierto?.pedido.acciones
  return (
    <BottomSheet visible={!!abierto} onClose={() => { if (!ocupado) cerrar(false) }} accessibilityLabel={TITULO_GUARDAR_ANTES_DE_SALIR}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <IconoEnCuadro icono={Save} color={c.brandInk} testID="aviso-salida-icono" />
        <View style={{ flex: 1, gap: space[1] }}>
          <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>{TITULO_GUARDAR_ANTES_DE_SALIR}</Text>
          <Text style={{ ...typeScale.secundario, color: c.textMuted }}>
            {resumen ? `Queda como borrador y lo retomás desde ${resumen.retomaEn}.` : MENSAJE_GUARDAR_ANTES_DE_SALIR}
          </Text>
        </View>
      </View>
      {resumen ? <TarjetaDeResumen resumen={resumen} /> : null}
      {error ? <Notice tone="peligro" testID="aviso-salida-error">{error}</Notice> : null}
      <View style={{ gap: space[2] }}>
        <Button variant="primario" label="Guardar borrador" disabled={ocupado} onPress={() => { if (acciones) void correr(acciones.guardar, ERROR_AL_GUARDAR_BORRADOR) }} />
        <Button variant="secundario" label="Seguir editando" disabled={ocupado} onPress={() => cerrar(false)} />
        <Button variant="peligroContorno" label="Descartar" disabled={ocupado} onPress={() => { if (acciones) void correr(acciones.descartar, ERROR_AL_DESCARTAR_BORRADOR) }} />
      </View>
    </BottomSheet>
  )
}
