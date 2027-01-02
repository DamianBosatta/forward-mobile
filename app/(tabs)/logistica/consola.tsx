import React, { useEffect, useMemo, useState } from 'react'
import { Linking, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { idDeRuta, useParametrosDeRuta } from '@/core/navigation/parametrosDeRuta'
import { useQueryClient } from '@tanstack/react-query'
import { useEnLinea, enPausaSinDatos } from '@/core/network/sinConexion'
import { FileText, RefreshCw, Truck, WifiOff } from 'lucide-react-native'
import { RequirePermission } from '@/core/ui'
import { BottomSheet, Button, Notice, Progress, formatImporte, TopBar, useMenuLeading, type TopBarAction } from '@/core/ui/fw'
import { MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { importe, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { safeHaptics } from '@/core/utils/haptics'
import { logger } from '@/core/utils/logger'
import { useFinalizarHojaRuta, useHojaRuta, useHojasDeRuta, useIniciarHojaRuta } from '@/libs/api-client'
import { getManifiestoUrl, useMediosCobroChofer } from '@/libs/api-client/logistica'
import { getNotaEntregaUrl } from '@/libs/api-client/ventas'
import { EstadoHojaRuta, type ParadaDto } from '@/libs/api-client/types'
import { esEstadoHojaRuta } from '@/core/constants/estados'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { esChofer } from '@/src/components/layout/menuModules'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { useParadasPospuestas } from '@/features/logistica/store/paradasPospuestas.store'
import { RouteSelector } from '@/features/logistica/components/RouteSelector'
import { AvisoHojaGuardada } from '@/features/logistica/components/AvisoHojaGuardada'
import { HojaDeRutaVista } from '@/features/logistica/consola/HojaDeRutaVista'
import { paradasCobroDe } from '@/features/cobros/paradaCobro'
import { avisoDeFinalizar, paradasCobroSinResolver } from '@/features/logistica/consola/avisoFinalizar'
import { ReportarParada, type Resultado } from '@/features/logistica/consola/ReportarParada'
import { LlegueParada } from '@/features/logistica/consola/LlegueParada'
import { EntregaLista } from '@/features/logistica/consola/EntregaLista'
import { AvisadoVentas } from '@/features/logistica/consola/AvisadoVentas'
import { ColaConsola, encolarPosponer, resuelveParada, useColaConsola } from '@/features/logistica/cola'
import { callarAvisoDeLlegada, deshacerLlegada, marcarLlegada, rutaEnElTelefono } from '@/features/logistica/consola/llegadaDeParada'
import { AbreParadaPedida } from '@/features/logistica/llegada/AbreParadaPedida'
import { PermisoGps } from '@/features/logistica/gps/PermisoGps'
import { AvisoBateria } from '@/features/logistica/gps/AvisoBateria'
import { terminarRegistroGps } from '@/features/logistica/gps/registroGps'
import { AvisoSinRegistro } from '@/features/logistica/consola/AvisoSinRegistro'
import { useRegistroGps } from '@/features/logistica/gps/useRegistroGps'
import { useOfertaDeHuella } from '@/core/auth/store/ofertaDeHuella.store'
import { useConfirmarReporte } from '@/features/logistica/consola/useConfirmarReporte'
import { avisoDePosponer, idDeItem, siguienteParada, destinoDeGuia, destinoDelDeposito, textoDeAvance, urlComoLlegar, urlLlamar } from '@/features/logistica/consola/hojaDeRuta'
import { formatDistancia } from '@/features/logistica/consola/entrega'
import { tituloDelDia } from '@/features/ventas/lib/agruparPorDia'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { sharePdf } from '@/features/pedidos/lib/sharePdf'
import { diaArgentina, parseDateSafe, partesArgentina } from '@/core/utils/fecha'
import { useAhoraArgentina } from '@/core/utils/useAhoraArgentina'
import { invalidarLogistica } from '@/libs/api-client/invalidaciones'
import { useAccionAvisos } from '@/features/notificaciones'
import { useRefrescarAlEnfocar } from '@/core/hooks/useRefrescarAlEnfocar'

const horaDe = (ms: number) => {
  const p = partesArgentina(ms)
  return `${String(p.hora).padStart(2, '0')}:${String(p.minuto).padStart(2, '0')}`
}

/**
 * Consola del chofer (plan §11, lámina ChoferRuta). Muestra qué cobrar por parada y el total del día (lo decide
 * el servidor). La entrega va por la operación única `entregar` (cobro mixto, fotos, firma, devolución); un
 * "no se pudo entregar" sigue por `reportar-parada`.
 */
export default function ConsolaChoferScreen() {
  useRefrescarAlEnfocar()
  const c = useColors()
  const router = useRouter()
  const menu = useMenuLeading()
  const accionAvisos = useAccionAvisos()
  const { id } = useParametrosDeRuta({ id: idDeRuta })
  const { user, canDo, hasCapability, isSuperAdmin } = useAuthStore()
  // Sin permiso de viajes no se consulta nada: el servidor respondería 403. La oficina que arma
  // viajes (CAP_ARMAR_VIAJES) también abre una hoja (GET hojas-ruta/{id}).
  const puedeVerViajes = canDo('MOD_VIAJES', 'read') || hasCapability('CAP_ARMAR_VIAJES')
  // El inicio del chofer es esta misma pantalla; el resto vuelve a los pedidos de logística.
  const volverA = esChofer(canDo, hasCapability) ? '/(tabs)' : '/(tabs)/logistica/picking'
  const { activeTripId, setActiveTripId, clearActiveTrip } = useLogisticaStore()
  // The open trip kept on the phone (its own persistence): it serves offline after any restart or OTA.
  const activeTrip = useHojaRutaGuardada((s) => s.hoja)
  const guardadaEl = useHojaRutaGuardada((s) => s.guardadaEl)
  const guardarHoja = useHojaRutaGuardada((s) => s.guardar)
  const updateStopStatus = useHojaRutaGuardada((s) => s.updateStopStatus)
  const [rutaElegida, setRutaElegida] = useState<string | null>(null)
  // La hoja que el chofer acaba de dejar con "Cambiar de ruta": la lista vieja no la vuelve a elegir sola.
  const [descartada, setDescartada] = useState<string | null>(null)
  const qc = useQueryClient()
  // "¡Llegué!" abre primero la pantalla de la parada; de ahí se pasa al reporte (entregué todo / no pude entregar).
  const [llegue, setLlegue] = useState<{ parada: ParadaDto; numero: number } | null>(null)
  const [reportando, setReportando] = useState<{ parada: ParadaDto; numero: number; resultado: Resultado } | null>(null)
  // Sin señal el chofer sigue trabajando: lo que reporta queda en la cola del teléfono y sale solo (EnvioConsolaSinSenal).
  const enLinea = useEnLinea()
  const [revisadoA, setRevisadoA] = useState(() => Date.now())
  /** Lámina chofer-06: la entrega que acaba de quedar registrada. */
  const [lista, setLista] = useState<{ parada: ParadaDto; cobrado: number; piezas: number; claveCola: string | null } | null>(null)
  const [errorReporte, setErrorReporte] = useState<string | null>(null)
  const [finalizando, setFinalizando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  /** chofer-07-estados, "Guardado sin señal": lo último que se reportó quedó en el teléfono. */
  const [guardado, setGuardado] = useState(false)
  /** Cierre de "No pude entregar": `claveCola` es la de la cola si quedó en el teléfono por falta de señal. */
  const [avisado, setAvisado] = useState<{ claveCola: string | null } | null>(null)
  /** El cobro que hay que abrir porque el chofer tocó el aviso de llegada. */
  const [cobroPedido, setCobroPedido] = useState<string | null>(null)
  const [notaCargando, setNotaCargando] = useState(false)
  /** La última parada que dejó "para más tarde", con su viaje: de ahí sale el aviso de cuál es la próxima. */
  const [recienPospuesta, setRecienPospuesta] = useState<{ hojaId: string; paradaId: string } | null>(null)

  // Sin id de navegación, un viaje cerrado que quedó guardado no secuestra la consola.
  useEffect(() => {
    const guardado = useHojaRutaGuardada.getState().hoja
    const cerrado = esEstadoHojaRuta(guardado?.estado, 'Finalizada', 'Cancelada')
    if (!id && cerrado) clearActiveTrip()
  }, [id, clearActiveTrip])

  // Same name as the Hojas list the trip is opened from; without an id it is today's trip.
  const tituloDeBarra = id ? 'Hoja de ruta' : 'Viaje de hoy'
  const objetivo = id || activeTripId || rutaElegida || ''
  // El servidor devuelve todo el historial del chofer: se piden solo las de hoy (día argentino) y sin las canceladas.
  const hoy = diaArgentina(useAhoraArgentina())
  const buscar = puedeVerViajes && !id && !activeTripId && !!user?.id
  const rutas = useHojasDeRuta({ choferId: user?.id, fecha: hoy }, { enabled: buscar })
  // Un viaje en curso que salió otro día (pasada la medianoche, sin cerrar) sigue siendo del chofer: se pide aparte, sin fecha.
  const enCurso = useHojasDeRuta({ choferId: user?.id, estado: EstadoHojaRuta.EnCurso }, { enabled: buscar })
  const rutasDeHoy = useMemo(() => {
    const vistas = new Set<string>()
    return [...(enCurso.data ?? []), ...(rutas.data ?? [])].filter((r) => {
      if (esEstadoHojaRuta(r.estado, 'Cancelada') || vistas.has(r.id)) return false
      vistas.add(r.id)
      return true
    })
  }, [rutas.data, enCurso.data])
  useEffect(() => {
    if (id || activeTripId) return
    // Un viaje en curso manda: hay que cerrarlo antes de arrancar otro.
    const abiertas = rutasDeHoy.filter((r) => esEstadoHojaRuta(r.estado, 'EnCurso'))
    const unica = abiertas.length === 1 ? abiertas[0] : rutasDeHoy.length === 1 ? rutasDeHoy[0] : null
    if (unica && unica.id !== descartada) setRutaElegida(unica.id ?? null)
  }, [rutasDeHoy, id, activeTripId, descartada])

  const remota = useHojaRuta(puedeVerViajes ? objetivo : '')
  useEffect(() => {
    if (!remota.data) return
    guardarHoja(remota.data)
    // Un viaje cerrado se muestra pero no queda fijado: si no, tapa al que esté en curso y no se vuelven a pedir los de hoy.
    if (!id && esEstadoHojaRuta(remota.data.estado, 'Finalizada', 'Cancelada')) {
      setRutaElegida(remota.data.id ?? null)
      setActiveTripId(null)
      return
    }
    setActiveTripId(remota.data.id ?? null)
  }, [remota.data, id, guardarHoja, setActiveTripId])

  const cola = useColaConsola()
  const usuarioId = user?.id ?? ''
  const iniciar = useIniciarHojaRuta()
  const finalizar = useFinalizarHojaRuta()

  // El guardado sirve sin señal, pero solo si es el viaje pedido; si no, manda el servidor.
  const viaje = activeTrip && activeTrip.id === objetivo ? activeTrip : remota.data ?? null
  // The stops left "for later" on this phone (its own persistence, per trip): the order is local; the office only gets the visit.
  const ordenLocal = useParadasPospuestas((s) => (viaje ? s.porHoja[viaje.id] : undefined))
  const soloLectura = !!viaje && !isSuperAdmin() && viaje.choferId !== user?.id
  // Los medios de cobro se bajan mientras hay señal: quien entrega tiene que poder cobrar sin ella.
  useMediosCobroChofer(!!viaje && !soloLectura && esEstadoHojaRuta(viaje.estado, 'EnCurso'))
  // El GPS es del viaje del chofer asignado: quien mira la hoja de otro no registra nada.
  // The fingerprint offer shows up at the same time after a login: the location sheet waits for its answer.
  const ofertaDeHuella = useOfertaDeHuella((st) => st.pendiente !== null)
  const gps = useRegistroGps(viaje && viaje.choferId === user?.id ? viaje.id : undefined, user?.id, !!viaje && esEstadoHojaRuta(viaje.estado, 'EnCurso'))

  const { confirmar: confirmarReporte, enviando } = useConfirmarReporte({
    usuarioId, hojaId: viaje?.id, reportando, setReportando, setErrorReporte, setLista, setGuardado, setAvisado, setAviso,
    alRefrescarHoja: () => { void remota.refetch() },
  })

  if (!puedeVerViajes) {
    return (
      <RequirePermission module="MOD_VIAJES" action="read" mode="screen">
        {null}
      </RequirePermission>
    )
  }

  // chofer-07-estados: bloques con la forma real de la pantalla; el texto dice qué se espera.
  if ((remota.isLoading || ((rutas.isLoading || enCurso.isLoading) && !objetivo)) && !viaje) {
    return (
      <View accessibilityLabel="Cargando la hoja de ruta" accessibilityLiveRegion="polite" style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title={tituloDeBarra} leading={menu} actions={[accionAvisos]} />
        <View style={{ padding: space[4], gap: space[3] }}>
          <View style={{ height: 24, width: '60%', borderRadius: radii.pastilla, backgroundColor: c.surface }} />
          <View style={{ height: 12, borderRadius: radii.pastilla, backgroundColor: c.surface }} />
          <View style={{ height: 220, borderRadius: radii.tarjetaPlana, backgroundColor: c.surface }} />
          <Text style={{ ...typeScale.cuerpo, color: c.textSecondary, textAlign: 'center' }}>Buscando tu viaje…</Text>
        </View>
      </View>
    )
  }

  if (!id && !activeTripId && !rutaElegida && rutasDeHoy.length > 1) {
    return (
      <RequirePermission module="MOD_VIAJES" action="read" mode="screen">
        <View style={{ flex: 1, backgroundColor: c.bg }}>
          <TopBar title="Elegí la hoja de ruta" leading={menu} actions={[accionAvisos]} />
          <RouteSelector routes={rutasDeHoy} onSelect={setRutaElegida} />
        </View>
      </RequirePermission>
    )
  }

  const leading = id ? { kind: 'atras' as const, onPress: () => router.replace(volverA as never) } : menu

  // One refetch for the empty screen and the trip view (pull to refresh): a stale trip never starts GPS tracking.
  const revisando = rutas.isRefetching || enCurso.isRefetching || remota.isRefetching
  const revisar = async () => {
    safeHaptics.impact('light')
    void gps.reintentar()
    await Promise.all([rutas.refetch(), enCurso.refetch(), remota.refetch()])
    setRevisadoA(Date.now())
  }

  if (!viaje) {
    const conError = [remota, rutas, enCurso].some((q) => q.isError || enPausaSinDatos(q))
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title={tituloDeBarra} leading={leading} actions={[accionAvisos]} />
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space[4], gap: space[4] }}
          refreshControl={<RefreshControl refreshing={revisando} onRefresh={revisar} />}
        >
          <View accessibilityRole={conError ? 'alert' : undefined} style={{ alignItems: 'center', gap: space[3] }}>
            <View style={{ width: 96, height: 96, borderRadius: radii.pastilla, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
              {conError || !enLinea ? <WifiOff size={40} color={c.textSecondary} /> : <Truck size={40} color={c.textSecondary} />}
            </View>
            <Text accessibilityRole="header" style={{ ...typeScale.tituloGrande, color: c.text, textAlign: 'center' }}>
              {conError ? 'No pudimos traer tu viaje' : 'Hoy no tenés viaje'}
            </Text>
            <Text style={{ ...typeScale.cuerpo, color: c.textSecondary, textAlign: 'center' }}>
              {conError ? 'Revisá la señal y probá de nuevo.' : 'No tenés una hoja de ruta para hoy ni en curso.'}
            </Text>
            {!conError ? (
              <Text style={{ ...typeScale.secundario, color: c.textSecondary, textAlign: 'center' }}>{`Última revisión: ${horaDe(revisadoA)}`}</Text>
            ) : null}
          </View>
          {/* TODO API: el número de Logística no tiene campo hoy; cuando llegue de la config va "Llamar a Logística" (urlLlamar). */}
          <Button size="xl" icon={revisando ? undefined : RefreshCw} label={conError ? 'Probar de nuevo' : 'Revisar de nuevo'} loading={revisando} onPress={revisar} />
          <Button size="xl" label="Volver" variant="secundario" onPress={() => router.replace(volverA as never)} />
        </ScrollView>
      </View>
    )
  }

  // Lo reportado sin señal que todavía no salió ya cuenta como hecho, aunque el servidor aún no lo sepa.
  const deEsteViaje = cola.items.filter((a) => a.hojaDeRutaId === viaje.id)
  // A "Volver más tarde" resolves nothing: it neither blocks closing the trip nor counts as a report still to send.
  const reportes = deEsteViaje.filter(resuelveParada)
  const esperando = reportes.filter((a) => a.estado.tipo === 'esperando').length
  // Actions left for review were not sent either (RED-01): the pill retries or discards them before the trip closes.
  const enRevision = reportes.length - esperando
  const sinMandar = esperando + enRevision
  const paradasCobro = paradasCobroDe(viaje)
  // Lo cobrado sin señal también cuenta como hecho: la próxima parada sale de la lista ya con eso aplicado.
  // Lo mismo con "¡Llegué!" y su "Deshacer".
  const { detalles, cobros: cobrosConCola, proveedores: paradasProveedor, resumen } = rutaEnElTelefono(viaje, deEsteViaje, ordenLocal)
  const finalizada = esEstadoHojaRuta(viaje.estado, 'Finalizada')
  // Documentada (confirmada con remitos, sin salir) se inicia igual que Programada.
  const programada = esEstadoHojaRuta(viaje.estado, 'Programada', 'Documentada')
  // La oficina puede cancelar una hoja mientras no salió (#860): ya no se inicia ni se reporta.
  const cancelada = esEstadoHojaRuta(viaje.estado, 'Cancelada')
  // Solo el chofer asignado (o el administrador de sistemas) reporta; el servidor lo exige igual.
  const fecha = parseDateSafe(viaje.fechaSalida)
  const subtitulo = [fecha ? tituloDelDia(fecha) : null, viaje.vehiculoPatente].filter(Boolean).join(' · ')
  // El manifiesto existe desde que el viaje arranca; antes daría 404.
  const conManifiesto = esEstadoHojaRuta(viaje.estado, 'EnCurso') || finalizada

  // "Volver más tarde": the stop stays Pendiente. This phone moves it to the end of the route at once, with or without
  // signal, and the queue tells the office that the driver passed by and when. "Ir ahora" stays on the phone.
  const puedePosponer = !soloLectura && esEstadoHojaRuta(viaje.estado, 'EnCurso')
  // Read from the trip on screen: it never outlives its trip and it follows the route as the stops get done.
  const avisoPosponer = puedePosponer && recienPospuesta?.hojaId === viaje.id ? avisoDePosponer(resumen, recienPospuesta.paradaId) : null
  const posponer = (paradaId: string, deCobro = false) => {
    if (!puedePosponer) return
    // A second tap before the screen repaints is the same visit: the store already has it and this render does not.
    if (useParadasPospuestas.getState().porHoja[viaje.id]?.pospuestas[paradaId] !== ordenLocal?.pospuestas[paradaId]) return
    const ahora = Date.now()
    callarAvisoDeLlegada(usuarioId, viaje, paradaId)
    useParadasPospuestas.getState().posponer(viaje.id, paradaId, ahora)
    setRecienPospuesta({ hojaId: viaje.id, paradaId })
    setLlegue(null)
    setReportando(null)
    safeHaptics.impact('light')
    const clienteNombre = (deCobro ? cobrosConCola : detalles).find((p) => p.id === paradaId)?.clienteNombre ?? ''
    try {
      if (usuarioId) encolarPosponer(usuarioId, { hojaDeRutaId: viaje.id, paradaId, clienteNombre, deCobro }, ahora)
    } catch (e) {
      // The stop is already postponed on the phone; not being able to store the notice must not stop the driver.
      logger.error(e)
    }
  }
  const irAhora = (paradaId: string) => {
    if (!puedePosponer) return
    useParadasPospuestas.getState().irAhora(viaje.id, paradaId)
    setRecienPospuesta(null)
  }

  const deshacer = (paradaId: string) => {
    safeHaptics.impact('light')
    deshacerLlegada(usuarioId, viaje, paradaId)
  }
  // El aviso "¿Llegaste a…?" ya marcó la hora: acá solo se abre esa parada. Un reporte a medio cargar no se pierde.
  const abrirPedida = (paradaId: string) => {
    if (!puedePosponer || reportando) return
    setErrorReporte(null)
    setRecienPospuesta(null)
    setLista(null)
    setAvisado(null)
    const item = [resumen.proxima, ...resumen.despues, ...resumen.pospuestas].find((i) => i && idDeItem(i) === paradaId)
    if (item && 'parada' in item) setLlegue({ parada: item.parada, numero: item.numero })
    else if (cobrosConCola.some((p) => p.id === paradaId)) { setLlegue(null); setCobroPedido(paradaId) }
  }

  const compartirManifiesto = async () => {
    setAviso(null)
    const r = await sharePdf(getManifiestoUrl(viaje.id), `manifiesto-${viaje.id.slice(0, 8)}.pdf`)
    if (!r.ok) setAviso(r.message)
  }
  const acciones: TopBarAction[] = conManifiesto
    ? [{ icon: FileText, accessibilityLabel: 'Compartir manifiesto', onPress: compartirManifiesto }]
    : []

  const compartirNota = async (p: ParadaDto) => {
    if (notaCargando) return
    setAviso(null)
    setNotaCargando(true)
    const r = await sharePdf(getNotaEntregaUrl(p.ventaId), `nota-entrega-${p.ventaId.slice(0, 8)}.pdf`)
    setNotaCargando(false)
    if (!r.ok) setAviso(r.message)
  }

  const abrir = async (url: string | null) => {
    if (!url) return
    try {
      await Linking.openURL(url)
    } catch {
      setAviso('No se pudo abrir esa aplicación en el equipo.')
    }
  }

  // S1/S2: primero se cierra la pantalla y después se abre la guía: si Google Maps no abre, el chofer ya está en la
  // próxima parada y ve el aviso del viaje.
  const siguiente = siguienteParada(resumen, cobrosConCola)
  const deposito = destinoDelDeposito(viaje)
  const pasoQueSigue = (cerrar: () => void) => {
    const guiar = (destino: string) => {
      cerrar()
      setAviso(null)
      abrir(urlComoLlegar(destino, { guiar: true }))
    }
    return {
      siguiente,
      onCerrar: cerrar,
      onSiguiente: () => { if (siguiente) guiar(destinoDeGuia(siguiente)) },
      onDeposito: deposito ? () => guiar(deposito) : undefined,
      onTermine: () => {
        cerrar()
        // Con acciones sin mandar el servidor rechazaría el cierre: el pie muestra cuántas faltan.
        if (sinMandar === 0) setFinalizando(true)
      },
    }
  }

  const accionViaje = async (accion: 'iniciar' | 'finalizar') => {
    setAviso(null)
    try {
      if (accion === 'iniciar') {
        await iniciar.mutateAsync(viaje.id)
        // Sin esperarlo: un permiso o el GPS nunca frenan el viaje.
        void gps.alIniciar()
        remota.refetch()
        return
      }
      await finalizar.mutateAsync(viaje.id)
      if (user?.id) void terminarRegistroGps(viaje.id, user.id)
      setFinalizando(false)
      clearActiveTrip()
      router.replace(volverA as never)
    } catch (e) {
      setFinalizando(false)
      // Un 409 puede ser que la oficina la canceló o la cambió: se vuelve a pedir lo que dice el servidor.
      remota.refetch()
      void invalidarLogistica(qc)
      setAviso(mensajeDelServidor(e, accion === 'iniciar' ? 'No se pudo iniciar el recorrido.' : 'No se pudo cerrar el viaje.'))
    }
  }

  const porcentaje = resumen.totalParadas > 0 ? Math.round((resumen.paradasHechas / resumen.totalParadas) * 100) : 0
  // chofer-01-viaje: progreso y total a cobrar del día arriba de la próxima parada.
  const cabecera = (
    <View testID="consola-progreso" style={{ gap: space[2], borderBottomWidth: 1, borderColor: c.border, paddingBottom: space[3] }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{textoDeAvance(resumen.paradasHechas, resumen.totalParadas)}</Text>
        <Text style={{ ...typeScale.secundario, ...importe, color: c.textSecondary }}>{`${porcentaje} %`}</Text>
      </View>
      <Progress value={resumen.paradasHechas} max={resumen.totalParadas} accessibilityLabel="Paradas hechas" />
      {/* Lo calcula el servidor; un servidor anterior no lo manda y no se muestra. */}
      {viaje.totalMontoCobrar != null ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space[2] }}>
          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>A cobrar hoy</Text>
          <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{formatImporte(viaje.totalMontoCobrar)}</Text>
        </View>
      ) : null}
      {/* With signal a postponement goes out by itself: the pill only lists it while there is none. */}
      <ColaConsola acciones={enLinea ? reportes : deEsteViaje} />
      {/* Los km son de la última ruta calculada: sin recalcular serían los del plan anterior. */}
      {viaje.rutaCalculada === true && viaje.distanciaTotalMetros > 0 ? (
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`Recorrido ${formatDistancia(viaje.distanciaTotalMetros)}`}</Text>
      ) : null}
    </View>
  )
  const avisos = (
    <View style={{ gap: space[2] }}>
      {/* chofer-01-viaje--sin-senal: se sigue trabajando; lo reportado queda en el teléfono y sale solo al volver. */}
      {!enLinea ? (
        <Notice tone="advertencia" title="Sin señal.">Seguí trabajando: se manda solo cuando vuelva.</Notice>
      ) : null}
      {/* MR-R6-01: sin señal se sigue mostrando la hoja guardada; si no es la de hoy, se avisa su fecha. */}
      {viaje === activeTrip ? <AvisoHojaGuardada enLinea={enLinea} guardadaEl={guardadaEl} /> : null}
      {guardado && esperando > 0 ? <Notice tone="info" title="Guardado sin señal.">Se manda cuando haya señal.</Notice> : null}
      {soloLectura ? <Notice tone="info">Esta hoja de ruta es de otro chofer: solo podés verla.</Notice> : null}
      {finalizada ? <Notice tone="exito" title="Viaje finalizado.">Quedó cerrado en el sistema.</Notice> : null}
      {cancelada ? <Notice tone="info" title="Hoja cancelada.">La oficina canceló esta hoja de ruta antes de salir.</Notice> : null}
      {/* `=== false`: un servidor anterior no manda el campo y no se avisa nada. */}
      {viaje.rutaCalculada === false && !finalizada && !cancelada ? (
        <Notice tone="info" title="Ruta sin recalcular.">La oficina cambió las paradas: el orden puede no ser el más corto.</Notice>
      ) : null}
      {gps.sinUbicacion ? <AvisoSinRegistro permiso={gps.permisoDenegado} alReintentar={() => { void gps.reintentarConDialogo() }} /> : null}
      {avisoPosponer ? <Notice tone="info">{avisoPosponer}</Notice> : null}
      {aviso ? <Notice tone="peligro">{aviso}</Notice> : null}
    </View>
  )

  const motivoSinMandar = [
    esperando > 0 ? `Falta mandar ${esperando} ${esperando === 1 ? 'acción' : 'acciones'}: esperá la señal para cerrar el viaje.` : '',
    enRevision === 1 ? '1 acción para revisar: reintentala o descartala para cerrar el viaje.' : '',
    enRevision > 1 ? `${enRevision} acciones para revisar: reintentalas o descartalas para cerrar el viaje.` : '',
  ].filter(Boolean).join(' ')
  // Se puede finalizar con cobros sin resolver (el servidor lo permite): se avisa cuántos y que vuelven a pendientes.
  const avisoCobros = avisoDeFinalizar(paradasCobroSinResolver(paradasCobro))
  // Una parada de solo cobro pendiente no frena el finalizar (contrato S9): solo cuentan las entregas.
  const todasReportadas = (resumen.total > 0 || (paradasCobro?.length ?? 0) > 0 || paradasProveedor.length > 0) && resumen.hechas === resumen.total
  const pie = soloLectura ? null : programada ? (
    <Button size="xl" label="Iniciar recorrido" loading={iniciar.isPending} onPress={() => accionViaje('iniciar')} />
  ) : finalizada || cancelada ? (
    !id ? (
      <Button size="xl" label="Cambiar de ruta" variant="secundario" onPress={() => {
        setDescartada(viaje.id)
        clearActiveTrip()
        setRutaElegida(null)
        void invalidarLogistica(qc)
      }} />
    ) : null
  ) : esEstadoHojaRuta(viaje.estado, 'EnCurso') && todasReportadas ? (
    sinMandar > 0 ? (
      <View style={{ gap: space[2] }}>
        <Button size="xl" label="Cerrar viaje" disabled onPress={() => undefined} />
        <MotivoDeshabilitado>{motivoSinMandar}</MotivoDeshabilitado>
      </View>
    ) : (
      <Button size="xl" label="Cerrar viaje" onPress={() => setFinalizando(true)} />
    )
  ) : null

  return (
    <RequirePermission module="MOD_VIAJES" action="read" mode="screen">
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title={tituloDeBarra} subtitle={subtitulo || undefined} leading={leading} actions={[...acciones, accionAvisos]} />
        <HojaDeRutaVista
          hojaDeRutaId={viaje.id}
          paradasCobro={paradasCobro}
          resumen={resumen}
          soloLectura={soloLectura}
          puedeReportar={esEstadoHojaRuta(viaje.estado, 'EnCurso')}
          cabecera={cabecera}
          avisos={avisos}
          onLlegue={(p) => {
            if (puedePosponer) marcarLlegada(usuarioId, viaje, p.id)
            setErrorReporte(null)
            setRecienPospuesta(null)
            setLlegue({ parada: p, numero: resumen.proxima?.numero ?? 0 })
          }}
          cobroAlFinal={puedePosponer && siguiente && 'cobro' in siguiente ? siguiente.cobro : undefined}
          onLlegueCobro={puedePosponer ? (p) => {
            marcarLlegada(usuarioId, viaje, p.id)
            setRecienPospuesta(null)
            setCobroPedido(p.id)
          } : undefined}
          onLlegueProveedor={puedePosponer ? (p) => {
            marcarLlegada(usuarioId, viaje, p.id)
            setRecienPospuesta(null)
          } : undefined}
          onComoLlegar={(parada) => abrir(urlComoLlegar(destinoDeGuia({ parada }), { guiar: true }))}
          onComoLlegarCobro={(cobro) => abrir(urlComoLlegar(destinoDeGuia({ cobro }), { guiar: true }))}
          onComoLlegarProveedor={(proveedor) => abrir(urlComoLlegar(destinoDeGuia({ proveedor }), { guiar: true }))}
          onLlamar={(p) => abrir(urlLlamar(p.telefono))}
          puedeLlamar={(p) => urlLlamar(p.telefono) !== null}
          onNota={compartirNota}
          notaCargando={notaCargando}
          onIrAhora={puedePosponer ? irAhora : undefined}
          onPosponerCobro={puedePosponer ? (paradaCobroId) => posponer(paradaCobroId, true) : undefined}
          onDeshacerLlegada={puedePosponer ? deshacer : undefined}
          cobroPedido={cobroPedido}
          onCobroPedidoAbierto={() => setCobroPedido(null)}
          pie={pie}
          refrescando={revisando}
          onRefrescar={revisar}
        />
        <AbreParadaPedida hojaId={viaje.id} onAbrir={abrirPedida} />
        {llegue ? (
          <LlegueParada
            key={llegue.parada.id}
            // La hora de llegada es la de ahora (marcada, deshecha), no la que tenía al abrirse.
            parada={detalles.find((p) => p.id === llegue.parada.id) ?? llegue.parada}
            onDeshacerLlegada={puedePosponer ? () => deshacer(llegue.parada.id) : undefined}
            onLlamarCliente={() => abrir(urlLlamar(llegue.parada.telefono))}
            onVolver={() => setLlegue(null)}
            onVolverMasTarde={puedePosponer ? () => posponer(llegue.parada.id) : undefined}
            onEntregueTodo={() => {
              setReportando({ ...llegue, resultado: 'entregado' })
              setLlegue(null)
            }}
            onNoPudeEntregar={() => {
              setReportando({ ...llegue, resultado: 'noEntregado' })
              setLlegue(null)
            }}
          />
        ) : null}
        {reportando ? (
          <ReportarParada
            key={reportando.parada.id}
            resultadoInicial={reportando.resultado}
            hojaDeRutaId={viaje.id}
            parada={reportando.parada}
            numero={reportando.numero}
            enviando={enviando}
            exigeFotoRemito={viaje.exigeFotoRemitoAlEntregar === true}
            error={errorReporte}
            onCerrar={() => setReportando(null)}
            onConfirmar={confirmarReporte}
            onVolverMasTarde={puedePosponer ? () => posponer(reportando.parada.id) : undefined}
          />
        ) : null}
        {lista ? (
          <EntregaLista
            parada={lista.parada}
            cobrado={lista.cobrado}
            piezas={lista.piezas}
            hechas={resumen.paradasHechas}
            total={resumen.totalParadas}
            claveCola={lista.claveCola}
            {...pasoQueSigue(() => setLista(null))}
          />
        ) : null}
        {avisado ? <AvisadoVentas claveCola={avisado.claveCola} {...pasoQueSigue(() => setAvisado(null))} /> : null}
        <BottomSheet visible={finalizando} onClose={() => setFinalizando(false)} accessibilityLabel="Cerrar viaje">
          <Text style={{ ...typeScale.seccion, color: c.text }}>¿Cerrar el viaje?</Text>
          <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>Todas las paradas están reportadas. El viaje queda cerrado.</Text>
          {avisoCobros ? <Notice tone="advertencia" title={avisoCobros.titulo}>{avisoCobros.detalle}</Notice> : null}
          <Button label={avisoCobros ? 'Cerrar igual' : 'Cerrar viaje'} loading={finalizar.isPending} onPress={() => accionViaje('finalizar')} />
          <Button label="Cancelar" variant="secundario" onPress={() => setFinalizando(false)} />
        </BottomSheet>
        <AvisoBateria visible={gps.avisoBateria && !ofertaDeHuella && !gps.preguntar} onAbrirAjustes={gps.abrirAjustesDeBateria} onAhoraNo={gps.descartarAvisoBateria} />
        <PermisoGps visible={gps.preguntar && !ofertaDeHuella} onAceptar={gps.aceptar} onRechazar={gps.rechazar} />
      </View>
    </RequirePermission>
  )
}
