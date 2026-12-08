import React from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check, Navigation } from 'lucide-react-native'
import { useResponsive } from '@/libs/useResponsive'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, Notice, StatusChip, formatImporte, useColumnaDeFormulario } from '@/core/ui/fw'
import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import type { ParadaNumerada, ResumenRuta } from './hojaDeRuta'
import { chipCobro, etiquetaNota, importeParada, leyendaSinCobro } from './cobroParada'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import { PARADA_COBRO_PENDIENTE } from '@/features/cobros/paradaCobro'
import { ParadaGrande } from './ParadaGrande'
import { ParadasCobro } from './ParadasCobro'
import { PlanParada } from './PlanParada'
import { HorarioDelDia } from './HorarioDelDia'
import { piezasDeParada, textoPiezas } from './piezasParada'

interface Props {
  resumen: ResumenRuta
  soloLectura: boolean
  /** Antes de iniciar el recorrido no se reporta: se ve la ruta, nada más. */
  puedeReportar: boolean
  /** "¡Llegué!": abre la pantalla de la parada. */
  onLlegue: (p: ParadaDto) => void
  onComoLlegar: (p: ParadaDto) => void
  onLlamar: (p: ParadaDto) => void
  puedeLlamar: (p: ParadaDto) => boolean
  /** Comparte el PDF de la nota de entrega de la parada. */
  onNota: (p: ParadaDto) => void
  notaCargando: boolean
  /** Progreso y total a cobrar del día, arriba de la próxima parada. */
  cabecera?: React.ReactNode
  /** Avisos (sin señal, hoja ajena…), entre la cabecera y la parada. */
  avisos?: React.ReactNode
  /** Acción del viaje en la barra fija (Iniciar recorrido, Finalizar, Cambiar de ruta). */
  pie?: React.ReactNode
  /** Hoja de la que salen las paradas de solo cobro (S9). */
  hojaDeRutaId?: string
  /** Paradas de solo cobro de la hoja. Una hoja vieja no las trae: sin ellas la vista queda como siempre. */
  paradasCobro?: ParadaCobro[]
  /** Pull to refresh: el spinner refleja el refetch de la hoja. */
  refrescando?: boolean
  onRefrescar?: () => void
}

/** Láminas chofer-01-viaje: próxima parada grande, las que siguen compactas y las hechas; barra fija con Ir y ¡Llegué!. */
export function HojaDeRutaVista({ resumen, soloLectura, puedeReportar, onLlegue, onComoLlegar, onLlamar, puedeLlamar, onNota, notaCargando, cabecera, avisos, pie, hojaDeRutaId, paradasCobro, refrescando = false, onRefrescar }: Props) {
  const c = useColors()
  const { bottom } = useSafeAreaInsets()
  const { proxima, despues, reportadas } = resumen
  // Tablet: la hoja queda en una columna legible, no estirada.
  const columnaForm = useColumnaDeFormulario()
  // Wide tablet: next stop on the left, the rest of the route on the right, using the full width.
  const { isTabletLandscape } = useResponsive()
  const dosColumnas = isTabletLandscape && !!proxima && despues.length > 0
  const columna = dosColumnas ? null : columnaForm
  const tituloSeccion = { ...typeScale.titulo, color: c.text }
  // Cada parada es su propia tarjeta (radio fila, sin sombra ni borde), separadas por 8.
  const lista = { gap: space[2] }
  const puedeLlegar = !!proxima && !soloLectura && puedeReportar
  const cobrosPendientes = (paradasCobro ?? []).filter((p) => p.estado === PARADA_COBRO_PENDIENTE).length

  const bloqueProxima = (
    <>
        {proxima ? (
          <ParadaGrande
            parada={proxima.parada}
            numero={proxima.numero}
            total={resumen.total}
            puedeLlamar={puedeLlamar(proxima.parada)}
            notaCargando={notaCargando}
            onLlamar={() => onLlamar(proxima.parada)}
            onNota={() => onNota(proxima.parada)}
          />
        ) : resumen.total > 0 ? (
          cobrosPendientes > 0 ? (
            // Una parada de solo cobro pendiente no frena el finalizar: se puede cobrar ahora o cerrar el viaje igual.
            <Notice tone="info" title="Entregas completas.">{`Te quedan ${cobrosPendientes} ${cobrosPendientes === 1 ? 'parada' : 'paradas'} de solo cobro.`}</Notice>
          ) : (
            <Notice tone="exito" title="Ruta completa.">Todas las paradas están reportadas.</Notice>
          )
        ) : (paradasCobro?.length ?? 0) > 0 ? null : (
          <Notice tone="info">Esta hoja de ruta no tiene paradas.</Notice>
        )}

    </>
  )
  const bloqueDespues = (
    <>
        {despues.length > 0 ? (
          <>
            <Text accessibilityRole="header" style={tituloSeccion}>{`Después (${despues.length})`}</Text>
            <View style={lista}>
              {despues.map((n) => (
                <Fila key={n.parada.id} n={n} />
              ))}
            </View>
          </>
        ) : null}

    </>
  )

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ padding: space[4], gap: space[3], ...columna }}
        refreshControl={onRefrescar ? <RefreshControl refreshing={refrescando} onRefresh={onRefrescar} /> : undefined}
      >
        {cabecera}
        {avisos}
        {dosColumnas ? (
          <View testID="consola-dos-columnas" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[4] }}>
            <View testID="consola-columna-proxima" style={{ flex: 1, gap: space[3] }}>{bloqueProxima}</View>
            <View testID="consola-columna-despues" style={{ flex: 1, gap: space[3] }}>{bloqueDespues}</View>
          </View>
        ) : (
          <>
            {bloqueProxima}
            {bloqueDespues}
          </>
        )}

        {hojaDeRutaId && paradasCobro && paradasCobro.length > 0 ? (
          <ParadasCobro hojaDeRutaId={hojaDeRutaId} paradas={paradasCobro} paradasDeEntrega={resumen.total} puedeReportar={!soloLectura && puedeReportar} />
        ) : null}

        {reportadas.length > 0 ? (
          <>
            <Text accessibilityRole="header" style={tituloSeccion}>{`Hechas (${reportadas.length})`}</Text>
            <View style={lista}>
              {reportadas.map((n) => (
                <Fila key={n.parada.id} n={n} />
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
      {proxima || pie ? (
        <View style={{ backgroundColor: c.bg, padding: space[4], paddingBottom: space[4] + bottom }}>
          <View style={{ gap: space[3], ...columna }}>
            {proxima ? (
              <View style={{ flexDirection: 'row', gap: space[3] }}>
                <View style={{ width: puedeLlegar ? 112 : undefined, flex: puedeLlegar ? undefined : 1 }}>
                  <Button size="xl" variant="secundario" icon={Navigation} label="Ir" accessibilityLabel="Cómo llegar" onPress={() => onComoLlegar(proxima.parada)} />
                </View>
                {puedeLlegar ? (
                  <View style={{ flex: 1 }}>
                    <Button size="xl" variant="listo" icon={Check} label="¡Llegué!" onPress={() => onLlegue(proxima.parada)} />
                  </View>
                ) : null}
              </View>
            ) : null}
            {pie}
          </View>
        </View>
      ) : null}
    </View>
  )
}

function Fila({ n }: { n: ParadaNumerada }) {
  const c = useColors()
  const { parada, numero } = n
  const pendiente = parada.estado === EstadoParada.Pendiente
  return (
    <View
      accessible
      accessibilityLabel={`Parada ${numero}: ${parada.direccion}`}
      style={{
        minHeight: 64,
        paddingVertical: space[3],
        paddingHorizontal: space[5],
        gap: space[1],
        backgroundColor: c.surface,
        borderRadius: radii.fila,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text, flex: 1 }}>{`${numero} · ${parada.direccion}`}</Text>
        {/* Estado = texto + ícono del chip, nunca solo color. */}
        {parada.estado === EstadoParada.Entregado ? <StatusChip estado="entregado" /> : null}
        {parada.estado === EstadoParada.NoEntregado ? <StatusChip estado="porAutorizar" label="No entregado" /> : null}
        {pendiente ? <ChipCobro parada={parada} /> : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[2] }}>
        <Text style={{ ...typeScale.secundario, color: c.textSecondary, flex: 1 }}>
          {parada.estado === EstadoParada.NoEntregado && parada.motivoRechazo
            ? `${parada.clienteNombre} · ${parada.motivoRechazo}`
            : `${parada.clienteNombre} · ${textoPiezas(piezasDeParada(parada).total)}`}
        </Text>
        {/* Las ya reportadas (Hechas) muestran el total del pedido como antes: no hay nada que cobrar. */}
        {!pendiente ? (
          <Text style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{formatImporte(parada.montoTotal)}</Text>
        ) : leyendaSinCobro(parada) ? (
          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
            {[etiquetaNota(parada), leyendaSinCobro(parada)].filter(Boolean).join(' · ')}
          </Text>
        ) : (
          <Text style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{formatImporte(importeParada(parada).valor)}</Text>
        )}
      </View>
      {pendiente ? <PlanParada parada={parada} /> : null}
      {pendiente ? <HorarioDelDia horario={parada.horarioDelDia} /> : null}
    </View>
  )
}

function ChipCobro({ parada }: { parada: ParadaDto }) {
  const chip = chipCobro(parada)
  return chip ? <StatusChip estado={chip.estado} label={chip.label} /> : null
}
