import React from 'react'
import { View } from 'react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { diaDe, nombreLargo } from '@/features/calendario/semana'
import { Button, Notice, formatImporte } from '@/core/ui/fw'
import { formatToLocalTime } from '@/core/utils/fecha'
import { FilaDeInicio, ImporteDeFila, ListaEnTarjeta, TarjetaDeTexto } from '@/features/inicio/components/PiezasDeInicio'
import { useIniciarJornada } from '../hooks/useIniciarJornada'
import { useJornada } from '../hooks/useJornada'
import { descartarResumen, marcarCierreVisto } from '../lib/acciones'
import type { CierreLocal } from '../lib/estadoJornada'
import { textoDeDuracion } from '../lib/horario'
import { useUiJornada } from '../lib/uiJornada'
import { TEXTOS } from '../textos'
import { ExplicacionDeJornada } from './ExplicacionDeJornada'
import { PantallaDeJornada } from './PantallaDeJornada'

/**
 * Lo que la jornada tiene para decir antes del inicio de siempre, de a una cosa: el cierre automático, el resumen de la
 * que cerró, o el pedido de iniciarla. Sin nada de eso (o para quien no usa jornada) se ve `children`, que queda montado
 * siempre: en el inicio del chofer está la consola, con una entrega a medio cargar y el GPS del viaje.
 */
export function JornadaEnInicio({ children }: { children: React.ReactNode }) {
  const pantalla = usePantallaDeJornada()
  return (
    <>
      {pantalla}
      <View key="contenido" style={pantalla ? { display: 'none' } : { flex: 1 }}>{children}</View>
    </>
  )
}

/** La pantalla de la jornada que va delante del inicio; null si no hay ninguna. */
function usePantallaDeJornada(): React.ReactElement | null {
  const { usuarioId, ahora, avisoCierre, cierre, falta, soloConsulta } = useJornada()
  const user = useAuthStore((s) => s.user)
  const saludo = `Hola, ${user?.nombre || user?.username || ''}`.trim()
  const hoy = nombreLargo(diaDe(ahora))

  if (usuarioId && avisoCierre) {
    return (
      <PantallaDeJornada
        testID="jornada-cierre-automatico"
        titulo={saludo}
        subtitulo={hoy}
        acciones={<Button label={TEXTOS.cierreAutomatico.entendido} onPress={() => marcarCierreVisto(usuarioId)} />}
      >
        <Notice tone="advertencia">{TEXTOS.cierreAutomatico.texto(avisoCierre.hora)}</Notice>
      </PantallaDeJornada>
    )
  }
  if (usuarioId && cierre) return <Resumen cierre={cierre} onListo={() => descartarResumen(usuarioId)} />
  if (falta && !soloConsulta) return <Iniciar saludo={saludo} hoy={hoy} ahora={ahora} />
  return null
}

function Iniciar({ saludo, hoy, ahora }: { saludo: string; hoy: string; ahora: number }) {
  const { iniciar, iniciando } = useIniciarJornada()
  return (
    <PantallaDeJornada
      testID="jornada-inicio"
      titulo={saludo}
      subtitulo={hoy}
      acciones={
        <>
          <Button label={TEXTOS.inicio.iniciar} loading={iniciando} onPress={() => void iniciar()} />
          <Button variant="secundario" label={TEXTOS.inicio.soloConsultar} disabled={iniciando} onPress={() => useUiJornada.getState().soloConsultar()} />
        </>
      }
    >
      <ExplicacionDeJornada ahora={ahora} />
    </PantallaDeJornada>
  )
}

function Resumen({ cierre, onListo }: { cierre: CierreLocal; onListo: () => void }) {
  const { inicio, fin, duracion, ventas, cobros, sinTotales, listo, titulo } = TEXTOS.resumen
  const desde = Date.parse(cierre.iniciadaEn)
  const { resumen } = cierre
  return (
    <PantallaDeJornada testID="jornada-resumen" titulo={titulo} subtitulo={nombreLargo(diaDe(desde))} acciones={<Button label={listo} onPress={onListo} />}>
      <ListaEnTarjeta>
        <Dato etiqueta={inicio} valor={formatToLocalTime(cierre.iniciadaEn, 'HH:mm')} />
        <Dato etiqueta={fin} valor={formatToLocalTime(cierre.cerradaEn, 'HH:mm')} />
        <Dato etiqueta={duracion} valor={textoDeDuracion(Date.parse(cierre.cerradaEn) - desde)} />
      </ListaEnTarjeta>
      {resumen ? (
        <ListaEnTarjeta>
          <Dato etiqueta={ventas(resumen.cantidadVentas)} valor={formatImporte(resumen.totalVentas)} />
          <Dato etiqueta={cobros(resumen.cantidadCobros)} valor={formatImporte(resumen.totalCobros)} />
        </ListaEnTarjeta>
      ) : (
        <TarjetaDeTexto texto={sinTotales} />
      )}
    </PantallaDeJornada>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return <FilaDeInicio titulo={etiqueta} accessibilityLabel={`${etiqueta}: ${valor}`} derecha={<ImporteDeFila texto={valor} />} />
}
