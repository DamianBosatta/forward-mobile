import React, { useCallback, useEffect, useRef, useState } from 'react'
import { BackHandler, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useIsFocused } from 'expo-router/react-navigation'
import { Button } from '@/core/ui/fw'
import { useIniciarJornada } from '../hooks/useIniciarJornada'
import { useJornada } from '../hooks/useJornada'
import { TEXTOS } from '../textos'
import { ExplicacionDeJornada } from './ExplicacionDeJornada'
import { PantallaDeJornada } from './PantallaDeJornada'

/**
 * Pantalla para cobrar (S1): al entrar sin jornada pide iniciarla. Se decide solo al entrar: si la jornada se
 * cierra con un cobro a medias, no se tapa, y lo que frena es el botón de confirmar (`exigirJornada`). "Nueva venta" no
 * la usa: el tipo se elige adentro y un presupuesto no pide jornada.
 * Lo que ya estaba cargado queda montado detrás: estas pantallas viven en el drawer y desmontarlas lo perdería.
 */
export function ExigeJornada({ children }: { children: React.ReactNode }) {
  const { falta: hayQuePedirla, ahora } = useJornada()
  const [entroSinJornada, setEntroSinJornada] = useState(hayQuePedirla)
  useEffect(() => { if (!hayQuePedirla) setEntroSinJornada(false) }, [hayQuePedirla])
  const alEntrar = useCallback(() => setEntroSinJornada(true), [])

  const tapada = entroSinJornada && hayQuePedirla
  const [montada, setMontada] = useState(!tapada)
  if (!tapada && !montada) setMontada(true)

  return (
    <>
      {hayQuePedirla ? <PedidoAlEntrar tapada={tapada} alEntrar={alEntrar} ahora={ahora} /> : null}
      {montada ? <View key="contenido" style={tapada ? { display: 'none' } : { flex: 1 }}>{children}</View> : null}
    </>
  )
}

/** Montado solo mientras falta la jornada: mira cuándo se entra a la pantalla y muestra el pedido. */
function PedidoAlEntrar({ tapada, alEntrar, ahora }: { tapada: boolean; alEntrar: () => void; ahora: number }) {
  const enfocada = useIsFocused()
  const router = useRouter()
  const { iniciar, iniciando } = useIniciarJornada()
  const estabaEnfocada = useRef(enfocada)
  useEffect(() => {
    if (enfocada && !estabaEnfocada.current) alEntrar()
    estabaEnfocada.current = enfocada
  }, [enfocada, alEntrar])

  const volver = useCallback(() => {
    if (router.canGoBack()) router.back()
    else router.replace('/(tabs)' as never)
  }, [router])
  // Tapada, el atrás de Android sale de la pantalla y no retrocede un paso de lo que quedó detrás.
  useEffect(() => {
    if (!tapada || !enfocada) return
    const oyente = BackHandler.addEventListener('hardwareBackPress', () => { volver(); return true })
    return () => oyente.remove()
  }, [tapada, enfocada, volver])

  if (!tapada) return null
  return (
    <PantallaDeJornada
      testID="jornada-exigida"
      titulo={TEXTOS.exigida.titulo}
      onVolver={volver}
      acciones={
        <>
          <Button label={TEXTOS.inicio.iniciar} loading={iniciando} onPress={() => void iniciar()} />
          <Button variant="secundario" label={TEXTOS.exigida.ahoraNo} disabled={iniciando} onPress={volver} />
        </>
      }
    >
      <ExplicacionDeJornada ahora={ahora} />
    </PantallaDeJornada>
  )
}
