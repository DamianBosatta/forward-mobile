import React from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { Check, Navigation } from 'lucide-react-native'
import { useResponsive } from '@/libs/useResponsive'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, Notice, PieFijo, StatusChip, formatImporte, useColumnaDeFormulario } from '@/core/ui/fw'
import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import type { GrupoDeRuta, ItemPospuesto, ItemRuta, LugarDeGrupo, ParadaNumerada, ProveedorNumerado, ResumenRuta } from './hojaDeRuta'
import { horaDe } from '@/features/ventas/lib/agruparPorDia'
import { ChipPospuesta } from './ChipPospuesta'
import { chipCobro, etiquetaNota, importeParada, leyendaSinCobro, totalDelPedido } from './cobroParada'
import type { ParadaCobro } from '@/features/cobros/paradaCobro'
import { PARADA_COBRO_PENDIENTE } from '@/features/cobros/paradaCobro'
import { ParadaGrande } from './ParadaGrande'
import { TarjetaGrupo, pospuestaDelGrupo } from './GrupoParadaTarjeta'
import { ParadasCobro, TarjetaCobro } from './ParadasCobro'
import { TarjetaProveedor } from './TarjetaProveedor'
import type { ParadaProveedor } from './paradaProveedor'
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
  /** "¡Llegué!" at a collection that comes next: stores the time and opens its screen. */
  onLlegueCobro?: (p: ParadaCobro) => void
  /** The collection to go to once the deliveries are done, when the collections are a section of their own at the end. */
  cobroAlFinal?: ParadaCobro
  /** "¡Llegué!" at a supplier that comes next: stores the time; its card shows it. */
  onLlegueProveedor?: (p: ParadaProveedor) => void
  onComoLlegar: (p: ParadaDto) => void
  /** "Ir" cuando la próxima parada es un cobro (solo con el orden compartido). */
  onComoLlegarCobro?: (p: ParadaCobro) => void
  onComoLlegarProveedor?: (p: ParadaProveedor) => void
  onLlamar: (p: ParadaDto) => void
  puedeLlamar: (p: ParadaDto) => boolean
  /** Comparte el PDF de la nota de entrega de la parada. */
  onNota: (p: ParadaDto) => void
  notaCargando: boolean
  /** "Ir ahora" en una parada pospuesta (la que se dejó "para volver más tarde"): pasa a ser la próxima. Recibe el id de la parada o del cobro. */
  onIrAhora?: (id: string) => void
  /** "Volver más tarde" en la pantalla de un cobro de la lista mezclada. */
  onPosponerCobro?: (id: string) => void
  /** "Deshacer" de "Llegaste HH:MM" en un cobro o un proveedor. */
  onDeshacerLlegada?: (paradaId: string) => void
  /** El cobro que pidió abrir el aviso de llegada. */
  cobroPedido?: string | null
  onCobroPedidoAbierto?: () => void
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

/** El botón fijo de la próxima parada: registrar la llegada o, ya registrada, lo que sigue en esa parada. */
const TEXTO_BOTON_PARADA = { llegada: '¡Llegué!', entrega: 'Entregar', cobro: 'Cobrar' } as const

/** Láminas chofer-01-viaje: próxima parada grande, las que siguen compactas y las hechas; barra fija con Ir y ¡Llegué!. */
export function HojaDeRutaVista({ resumen, soloLectura, puedeReportar, onLlegue, onLlegueCobro, cobroAlFinal, onLlegueProveedor, onComoLlegar, onComoLlegarCobro, onComoLlegarProveedor, onLlamar, puedeLlamar, onNota, notaCargando, onIrAhora, onPosponerCobro, onDeshacerLlegada, cobroPedido, onCobroPedidoAbierto, cabecera, avisos, pie, hojaDeRutaId, paradasCobro, refrescando = false, onRefrescar }: Props) {
  const c = useColors()
  const { proxima, proximaCobro, proximaProveedor, despues, pospuestas, reportadas } = resumen
  // Los pedidos del mismo cliente (varios remitos); un resumen armado a mano o de una versión anterior puede no traerlos.
  const grupos = resumen.grupos ?? []
  // Con el orden compartido la próxima puede ser un cobro; "Ir" y el resto de la hoja siguen a la que toque.
  const hayProxima = !!proxima || !!proximaCobro || !!proximaProveedor
  const puedeCobrarAhora = !soloLectura && puedeReportar
  // Tablet: la hoja queda en una columna legible, no estirada.
  const columnaForm = useColumnaDeFormulario()
  // Wide tablet: next stop on the left, the rest of the route on the right, using the full width.
  const { isTabletLandscape } = useResponsive()
  const dosColumnas = isTabletLandscape && hayProxima && (despues.length > 0 || pospuestas.length > 0)
  const columna = dosColumnas ? null : columnaForm
  const tituloSeccion = { ...typeScale.titulo, color: c.text }
  // Cada parada es su propia tarjeta (radio fila, línea fina, sin sombra), separadas por 8.
  const lista = { gap: space[2] }
  const puedeLlegar = !!proxima && !soloLectura && puedeReportar
  const cobroQueSigue = proximaCobro?.cobro ?? (hayProxima ? undefined : cobroAlFinal)
  // The same button for whichever stop comes next. A supplier has no screen to open, so once marked its card says it all.
  const alLlegar = !puedeCobrarAhora ? undefined
    : proxima ? () => onLlegue(proxima.parada)
    : cobroQueSigue ? onLlegueCobro && (() => onLlegueCobro(cobroQueSigue))
    : proximaProveedor && !proximaProveedor.proveedor.llegadaMarcadaEn ? onLlegueProveedor && (() => onLlegueProveedor(proximaProveedor.proveedor))
    : undefined
  // `llegadaMarcadaEn` ya incluye la llegada que espera señal (`rutaEnElTelefono`). Un proveedor marcado no tiene botón.
  const textoAlLlegar = proxima ? (proxima.parada.llegadaMarcadaEn ? TEXTO_BOTON_PARADA.entrega : TEXTO_BOTON_PARADA.llegada)
    : cobroQueSigue?.llegadaMarcadaEn ? TEXTO_BOTON_PARADA.cobro
    : TEXTO_BOTON_PARADA.llegada
  // Con el orden compartido los cobros pendientes son parte de la lista: la ruta termina cuando no queda ninguna parada.
  const cobrosPendientes = resumen.mixto ? 0 : (paradasCobro ?? []).filter((p) => p.estado === PARADA_COBRO_PENDIENTE).length

  const deshacer = puedeCobrarAhora ? onDeshacerLlegada : undefined
  const pedido = { onDeshacerLlegada: deshacer, pedida: cobroPedido, onPedidaAbierta: onCobroPedidoAbierto }

  const tarjetaProveedor = (i: ProveedorNumerado) =>
    hojaDeRutaId ? <TarjetaProveedor key={i.proveedor.id} hojaDeRutaId={hojaDeRutaId} parada={i.proveedor} numero={i.numero} puedeMarcar={puedeCobrarAhora} onDeshacerLlegada={deshacer} /> : null

  const filaDe = (i: ItemRuta, abrir?: (id: string) => void) =>
    'proveedor' in i ? tarjetaProveedor(i) : 'cobro' in i ? (
      <TarjetaCobro key={i.cobro.id} parada={i.cobro} numero={i.numero} puedeCobrar={puedeCobrarAhora && i.cobro.estado === PARADA_COBRO_PENDIENTE} onCobrar={() => abrir?.(i.cobro.id)} />
    ) : (
      <Fila key={i.parada.id} n={i} />
    )

  // Una pospuesta se queda en la ruta con su número de siempre, la hora en que se pasó y "Ir ahora".
  const irAhoraDe = puedeCobrarAhora && onIrAhora ? onIrAhora : undefined
  const filaPospuesta = (i: ItemPospuesto, abrir?: (id: string) => void) =>
    'proveedor' in i ? tarjetaProveedor(i) : 'cobro' in i ? (
      <TarjetaCobro key={i.cobro.id} parada={i.cobro} numero={i.numero} puedeCobrar={puedeCobrarAhora && i.cobro.estado === PARADA_COBRO_PENDIENTE} onCobrar={() => abrir?.(i.cobro.id)} pospuestaA={i.pospuestaA} onIrAhora={irAhoraDe && (() => irAhoraDe(i.cobro.id))} />
    ) : (
      <Fila key={i.parada.id} n={i} pospuestaA={i.pospuestaA} onIrAhora={irAhoraDe && (() => irAhoraDe(i.parada.id))} />
    )

  // Un cliente con varios pedidos es una sola tarjeta (un remito por pedido), en la primera lista donde queda algo por cerrar.
  const grupoDe = (i: ItemRuta) => ('parada' in i ? grupos.find((g) => g.miembros.some((m) => m.parada.id === i.parada.id)) : undefined)
  const conGrupos = <T extends ItemRuta>(items: T[], lugar: LugarDeGrupo, fila: (i: T) => React.ReactNode, abrirGrupo?: (g: GrupoDeRuta) => (() => void) | undefined) => {
    const vistos = new Set<string>()
    return items.map((i) => {
      const g = grupoDe(i)
      if (!g) return fila(i)
      if (g.lugar !== lugar || vistos.has(g.clave)) return null
      vistos.add(g.clave)
      return <TarjetaGrupo key={g.clave} grupo={g} pospuestaA={lugar === 'pospuestas' ? pospuestaDelGrupo(g, resumen.pospuestas) : undefined} onIrAhora={abrirGrupo?.(g)} />
    })
  }

  const bloqueProxima = (abrir?: (id: string) => void) => (
    <>
        {proximaProveedor ? (
          tarjetaProveedor(proximaProveedor)
        ) : proximaCobro ? (
          <TarjetaCobro parada={proximaCobro.cobro} numero={proximaCobro.numero} puedeCobrar={puedeCobrarAhora} onCobrar={() => abrir?.(proximaCobro.cobro.id)} />
        ) : proxima ? (
          <ParadaGrande
            parada={proxima.parada}
            puedeLlamar={puedeLlamar(proxima.parada)}
            notaCargando={notaCargando}
            onLlamar={() => onLlamar(proxima.parada)}
            onNota={() => onNota(proxima.parada)}
            grupo={grupos.find((g) => g.lugar === 'proxima')}
            onEntregar={puedeLlegar ? () => onLlegue(proxima.parada) : undefined}
          />
        ) : resumen.total > 0 || resumen.mixto ? (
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
  const bloqueDespues = (abrir?: (id: string) => void) => (
    <>
        {despues.length > 0 ? (
          <>
            <Text accessibilityRole="header" style={tituloSeccion}>{`Después (${despues.length})`}</Text>
            <View style={lista}>
              {conGrupos(despues, 'despues', (n) => filaDe(n, abrir))}
            </View>
          </>
        ) : null}
        {pospuestas.length > 0 ? (
          <>
            <Text accessibilityRole="header" style={tituloSeccion}>{`Para volver más tarde (${pospuestas.length})`}</Text>
            <View style={lista}>
              {conGrupos(pospuestas, 'pospuestas', (n) => filaPospuesta(n, abrir), (g) => { const id = g.miembros.find((m) => pospuestas.some((p) => 'parada' in p && p.parada.id === m.parada.id))?.parada.id; return irAhoraDe && id ? () => irAhoraDe(id) : undefined })}
            </View>
          </>
        ) : null}

    </>
  )

  const cuerpo = (abrir?: (id: string) => void) => (
    <>
      {dosColumnas ? (
        <View testID="consola-dos-columnas" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[4] }}>
          <View testID="consola-columna-proxima" style={{ flex: 1, gap: space[3] }}>{bloqueProxima(abrir)}</View>
          <View testID="consola-columna-despues" style={{ flex: 1, gap: space[3] }}>{bloqueDespues(abrir)}</View>
        </View>
      ) : (
        <>
          {bloqueProxima(abrir)}
          {bloqueDespues(abrir)}
        </>
      )}
      {reportadas.length > 0 ? (
        <>
          <Text accessibilityRole="header" style={tituloSeccion}>{`Hechas (${reportadas.length})`}</Text>
          <View style={lista}>{conGrupos(reportadas, 'reportadas', (n) => filaDe(n, abrir))}</View>
        </>
      ) : null}
    </>
  )
  const conCobros = resumen.mixto && !!hojaDeRutaId && !!paradasCobro && paradasCobro.length > 0
  const numerosDeCobro = new Map<string, number>([...despues, ...pospuestas, ...reportadas, ...(proximaCobro ? [proximaCobro] : [])].flatMap((i) => ('cobro' in i ? [[i.cobro.id, i.numero] as const] : [])))

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ padding: space[4], gap: space[3], ...columna }}
        refreshControl={onRefrescar ? <RefreshControl refreshing={refrescando} onRefresh={onRefrescar} /> : undefined}
      >
        {cabecera}
        {avisos}
        {conCobros ? (
          // Orden compartido: una sola lista; el cobro se abre desde su fila y la pantalla de la parada cuelga de la sección.
          <ParadasCobro
            hojaDeRutaId={hojaDeRutaId}
            paradas={paradasCobro}
            paradasDeEntrega={resumen.total}
            numeros={numerosDeCobro}
            totalParadas={resumen.totalParadas}
            puedeReportar={puedeCobrarAhora}
            filas={({ abrir }) => cuerpo(abrir)}
            onPosponer={onPosponerCobro}
            {...pedido}
          />
        ) : (
          <>
            {cuerpo()}
            {hojaDeRutaId && paradasCobro && paradasCobro.length > 0 ? (
              <ParadasCobro hojaDeRutaId={hojaDeRutaId} paradas={paradasCobro} paradasDeEntrega={resumen.total} puedeReportar={puedeCobrarAhora} {...pedido} />
            ) : null}
          </>
        )}
      </ScrollView>
      {hayProxima || cobroQueSigue || pie ? (
        <PieFijo testID="consola-panel" style={{ borderTopWidth: 1, borderColor: c.border, borderTopLeftRadius: radii.hojaSuperior, borderTopRightRadius: radii.hojaSuperior }}>
          <View style={{ gap: space[3], ...columna }}>
            {/* La posición en la ruta acompaña a los botones: solo cuando la próxima es una entrega. */}
            {proxima ? <Text style={{ ...typeScale.seccion, color: c.text }}>{`Parada ${proxima.numero} de ${resumen.totalParadas}`}</Text> : null}
            {/* Apilados y a lo ancho; en tablet apaisada, en fila para no comerse el alto. */}
            {hayProxima || cobroQueSigue ? (
              <View style={{ flexDirection: isTabletLandscape ? 'row' : 'column', gap: space[3] }}>
                <View style={{ flex: isTabletLandscape ? 1 : undefined }}>
                  <Button size="xl" variant="secundario" icon={Navigation} label="Ir" accessibilityLabel="Cómo llegar" onPress={() => (proxima ? onComoLlegar(proxima.parada) : proximaProveedor ? onComoLlegarProveedor?.(proximaProveedor.proveedor) : cobroQueSigue && onComoLlegarCobro?.(cobroQueSigue))} />
                </View>
                {alLlegar ? (
                  <View style={{ flex: isTabletLandscape ? 1 : undefined }}>
                    <Button size="xl" variant="primario" icon={Check} label={textoAlLlegar} onPress={alLlegar} />
                  </View>
                ) : null}
              </View>
            ) : null}
            {pie}
          </View>
        </PieFijo>
      ) : null}
    </View>
  )
}

function Fila({ n, pospuestaA, onIrAhora }: { n: ParadaNumerada; pospuestaA?: number; onIrAhora?: () => void }) {
  const c = useColors()
  const { parada, numero } = n
  const pendiente = parada.estado === EstadoParada.Pendiente
  const pospuesta = pospuestaA !== undefined
  // Con "Ir ahora" la fila no es un solo elemento accesible: el botón tiene que poder enfocarse aparte del texto.
  const conBoton = pospuesta && !!onIrAhora
  const etiqueta = `Parada ${numero}: ${parada.direccion}${pospuesta ? `, pasaste ${horaDe(new Date(pospuestaA).toISOString())}` : ''}`
  return (
    <View
      accessible={!conBoton}
      accessibilityLabel={conBoton ? undefined : etiqueta}
      style={{
        minHeight: 64,
        paddingVertical: space[3],
        paddingHorizontal: space[5],
        gap: space[2],
        backgroundColor: c.surface,
        borderRadius: radii.tarjetaPlana,
      }}
    >
      <View accessible={conBoton} accessibilityLabel={conBoton ? etiqueta : undefined} style={{ gap: space[1] }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text, flex: 1 }}>{`${numero} · ${parada.direccion}`}</Text>
        {/* Estado = texto + ícono del chip, nunca solo color. */}
        {parada.estado === EstadoParada.Entregado ? <StatusChip estado="entregado" hecho /> : null}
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
        ) : (
          // S10: el total de la boleta se ve siempre; debajo, lo que no se cobra ("no se cobra") o lo que se cobra en la calle.
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{formatImporte(totalDelPedido(parada))}</Text>
            {leyendaSinCobro(parada) ? (
              <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
                {[etiquetaNota(parada), leyendaSinCobro(parada)].filter(Boolean).join(' · ')}
              </Text>
            ) : importeParada(parada).aCobrar ? (
              <Text style={{ ...typeScale.secundario, ...importe, color: c.textSecondary }}>{`A cobrar ${formatImporte(importeParada(parada).valor)}`}</Text>
            ) : null}
          </View>
        )}
      </View>
      {pendiente ? <PlanParada parada={parada} /> : null}
      {pendiente ? <HorarioDelDia horario={parada.horarioDelDia} /> : null}
      {pospuesta ? <ChipPospuesta pospuestaA={pospuestaA} /> : null}
      </View>
      {conBoton ? <Button label="Ir ahora" accessibilityLabel={`Ir ahora a la parada ${numero}: ${parada.direccion}`} onPress={onIrAhora} /> : null}
    </View>
  )
}


function ChipCobro({ parada }: { parada: ParadaDto }) {
  const chip = chipCobro(parada)
  return chip ? <StatusChip estado={chip.estado} label={chip.label} /> : null
}
