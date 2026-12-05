import { irA } from '@/core/navigation/irA'
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Linking, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useRouter, type Href } from 'expo-router'
import { idDeRuta, useParametrosDeRuta } from '@/core/navigation/parametrosDeRuta'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { FileText, RefreshCw, Truck, WifiOff } from 'lucide-react-native'
import { RequirePermission } from '@/core/ui'
import { BottomSheet, Button, Notice, Progress, TopBar, TotalsRow, useMenuLeading, type TopBarAction } from '@/core/ui/fw'
import { MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { esSinRespuesta } from '@/core/api/errores'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { safeHaptics } from '@/core/utils/haptics'
import { useEntregarParada, useFinalizarHojaRuta, useHojaRuta, useHojasDeRuta, useIniciarHojaRuta, useReportarParada } from '@/libs/api-client'
import { getManifiestoUrl } from '@/libs/api-client/logistica'
import { getNotaEntregaUrl } from '@/libs/api-client/ventas'
import { EstadoHojaRuta, type ParadaDto } from '@/libs/api-client/types'
import { esEstadoHojaRuta } from '@/core/constants/estados'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { esChofer } from '@/src/components/layout/menuModules'
import { useLogisticaStore } from '@/features/logistica/store/logistica.store'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { RouteSelector } from '@/features/logistica/components/RouteSelector'
import { AvisoHojaGuardada } from '@/features/logistica/components/AvisoHojaGuardada'
import { HojaDeRutaVista } from '@/features/logistica/consola/HojaDeRutaVista'
import { paradasCobroDe } from '@/features/cobros/paradaCobro'
import { avisoDeFinalizar, paradasCobroSinResolver } from '@/features/logistica/consola/avisoFinalizar'
import { ReportarParada, type Resultado, type ReporteParada } from '@/features/logistica/consola/ReportarParada'
import { LlegueParada } from '@/features/logistica/consola/LlegueParada'
import { EntregaLista } from '@/features/logistica/consola/EntregaLista'
import { AvisadoVentas } from '@/features/logistica/consola/AvisadoVentas'
import { claveDeParada, ColaConsola, encolarAccion, leerCola, olvidarClaveDeParada, olvidarRevisarDeParada, textoAccionesIlegibles, usoAviso, usoEntrega, useColaConsola, type DatosAccion } from '@/features/logistica/cola'
import { conAccionesEnCola } from '@/features/logistica/cola/conAccionesEnCola'
import { PermisoGps } from '@/features/logistica/gps/PermisoGps'
import { terminarRegistroGps } from '@/features/logistica/gps/registroGps'
import { useRegistroGps } from '@/features/logistica/gps/useRegistroGps'
import { piezasDeParada } from '@/features/logistica/consola/piezasParada'
import { resumenRuta, urlComoLlegar, urlLlamar } from '@/features/logistica/consola/hojaDeRuta'
import { clasificarFalloEntrega, formatDistancia } from '@/features/logistica/consola/entrega'
import type { CuerpoEntregaParada } from '@/libs/api-client/logistica'
import { nuevaClaveIdempotencia } from '@/core/utils/idempotencia'
import { tituloDelDia } from '@/features/ventas/lib/agruparPorDia'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { sharePdf } from '@/features/pedidos/lib/sharePdf'
import { diaArgentina, parseDateSafe, partesArgentina } from '@/core/utils/fecha'
import { useAhoraArgentina } from '@/core/utils/useAhoraArgentina'
import { invalidarLogistica } from '@/libs/api-client/invalidaciones'
import { useAccionAvisos } from '@/core/navigation/useAccionAvisos'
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
  const enLinea = useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
  )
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
  const [notaCargando, setNotaCargando] = useState(false)

  // Sin id de navegación, un viaje cerrado que quedó guardado no secuestra la consola.
  useEffect(() => {
    const guardado = useHojaRutaGuardada.getState().hoja
    const cerrado = esEstadoHojaRuta(guardado?.estado, 'Finalizada', 'Rendida', 'Cancelada')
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
    setActiveTripId(remota.data.id ?? null)
  }, [remota.data, guardarHoja, setActiveTripId])

  const cola = useColaConsola()
  const reportar = useReportarParada()
  const entregar = useEntregarParada()
  const usuarioId = user?.id ?? ''
  // Una clave por parada, la misma en cada reintento (también si se cierra y reabre la entrega o la app):
  // si la respuesta se perdió, el servidor contesta lo que ya registró en vez de cargarlo dos veces.
  // Stored on the phone, not in memory (RED-08), so it also survives an app restart.
  const claveDe = (paradaId: string) => claveDeParada(usuarioId, usoEntrega(paradaId))
  // Aviso "No pude entregar": una clave por intento de reporte, la misma en cada reintento (misma regla que la entrega).
  const claveAvisoDe = (paradaId: string) => claveDeParada(usuarioId, usoAviso(paradaId))
  // Guarda síncrona: un doble toque llega antes de que `isPending` se vea en pantalla.
  const reportandoYa = useRef(false)
  // MR-03: starting and closing the trip fail at once without signal (the notice says so) instead of a button loading
  // until the signal comes back; the server state decides what follows, as with any other error.
  const iniciar = useIniciarHojaRuta({ networkMode: 'always' })
  const finalizar = useFinalizarHojaRuta({ networkMode: 'always' })

  // El guardado sirve sin señal, pero solo si es el viaje pedido; si no, manda el servidor.
  const viaje = activeTrip && activeTrip.id === objetivo ? activeTrip : remota.data ?? null
  // El GPS es del viaje del chofer asignado: quien mira la hoja de otro no registra nada.
  const gps = useRegistroGps(viaje && viaje.choferId === user?.id ? viaje.id : undefined, user?.id, !!viaje && esEstadoHojaRuta(viaje.estado, 'EnCurso'))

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
          <View style={{ height: 220, borderRadius: radii.tarjetaGrande, backgroundColor: c.surface }} />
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

  const leading = id ? { kind: 'atras' as const, onPress: () => irA(router, volverA as Href, 'replace') } : menu

  if (!viaje) {
    const conError = remota.isError || rutas.isError || enCurso.isError
    // The button shows the spinner or the icon, never both.
    const revisando = rutas.isRefetching || enCurso.isRefetching
    const revisar = async () => {
      safeHaptics.impact('light')
      await Promise.all([rutas.refetch(), enCurso.refetch(), remota.refetch()])
      setRevisadoA(Date.now())
    }
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title={tituloDeBarra} leading={leading} actions={[accionAvisos]} />
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space[4], gap: space[4] }}
          refreshControl={<RefreshControl refreshing={rutas.isRefetching || enCurso.isRefetching} onRefresh={revisar} />}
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
          <Button size="xl" label="Volver" variant="secundario" onPress={() => irA(router, volverA as Href, 'replace')} />
        </ScrollView>
      </View>
    )
  }

  // Lo reportado sin señal que todavía no salió ya cuenta como hecho, aunque el servidor aún no lo sepa.
  const deEsteViaje = cola.items.filter((a) => a.hojaDeRutaId === viaje.id)
  const esperando = deEsteViaje.filter((a) => a.estado.tipo === 'esperando').length
  // Actions left for review were not sent either (RED-01): the pill retries or discards them before the trip closes.
  const enRevision = deEsteViaje.length - esperando
  const sinMandar = esperando + enRevision
  const detalles = conAccionesEnCola((viaje.detalles ?? []) as ParadaDto[], deEsteViaje)
  const resumen = resumenRuta(detalles)
  // MF-02: a trip the office already settled (Rendida) is as closed as a Finalizada one for the driver.
  const finalizada = esEstadoHojaRuta(viaje.estado, 'Finalizada', 'Rendida')
  // Documentada (confirmada con remitos, sin salir) se inicia igual que Programada.
  const programada = esEstadoHojaRuta(viaje.estado, 'Programada', 'Documentada')
  // La oficina puede cancelar una hoja mientras no salió (#860): ya no se inicia ni se reporta.
  const cancelada = esEstadoHojaRuta(viaje.estado, 'Cancelada')
  // Solo el chofer asignado (o el administrador de sistemas) reporta; el servidor lo exige igual.
  const soloLectura = !isSuperAdmin() && viaje.choferId !== user?.id
  const fecha = parseDateSafe(viaje.fechaSalida)
  const subtitulo = [fecha ? tituloDelDia(fecha) : null, viaje.vehiculoPatente].filter(Boolean).join(' · ')
  // El manifiesto existe desde que el viaje arranca; antes daría 404.
  const conManifiesto = esEstadoHojaRuta(viaje.estado, 'EnCurso') || finalizada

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

  const abrir = (url: string | null) => {
    if (!url) return
    Linking.openURL(url).catch(() => setAviso('No se pudo abrir esa aplicación en el equipo.'))
  }

  const guardarEntrega = (parada: ParadaDto, cuerpo: CuerpoEntregaParada, cobrado: number, fotoRemitoPendiente?: string) =>
    encolarAccion(usuarioId, {
      clave: cuerpo.claveIdempotencia ?? nuevaClaveIdempotencia(), hojaDeRutaId: viaje.id, paradaId: parada.id, clienteNombre: parada.clienteNombre,
      tipo: 'entrega', cuerpo, cobrado, conDevolucion: !!cuerpo.devolucion, ...(fotoRemitoPendiente ? { fotoRemitoPendiente } : {}),
    })

  const confirmarReporte = async (r: ReporteParada) => {
    if (!reportando || reportandoYa.current) return
    reportandoYa.current = true
    setErrorReporte(null)
    const { parada } = reportando
    if (r.entregado) {
      try {
        const cuerpo = { ...r.entrega, claveIdempotencia: claveDe(parada.id) }
        const cobrado = (r.entrega.cobro?.lineas ?? []).reduce((t, l) => t + (l.monto ?? 0), 0)
        const piezas = piezasDeParada(parada).total
        // Sin señal no se llama al servidor: queda en el teléfono con la misma clave y sale sola al volver.
        // F503: con entregas ya esperando en la cola también se encola, detrás de ellas: si se mandara directo
        // adelantaría a las anteriores (la cola sale en orden, una por vez).
        // MR-05: con la foto del remito todavía en el teléfono también se encola: la cola la sube y después manda la entrega.
        const guardada = !!r.fotoRemitoPendiente || !onlineManager.isOnline() || leerCola(usuarioId).some((a) => a.estado.tipo === 'esperando')
        if (guardada) guardarEntrega(parada, cuerpo, cobrado, r.fotoRemitoPendiente)
        else {
          await entregar.mutateAsync({ hojaDeRutaId: viaje.id, paradaId: parada.id, cuerpo })
          olvidarClaveDeParada(usuarioId, usoEntrega(parada.id))
          // The server has it now: whatever of this stop was left for review is stale (RED-01).
          olvidarRevisarDeParada(usuarioId, { tipo: 'entrega', hojaDeRutaId: viaje.id, paradaId: parada.id })
        }
        updateStopStatus(parada.id, { delivered: true, observations: r.entrega.observaciones ?? undefined })
        setLista({ parada, cobrado, piezas, claveCola: guardada ? cuerpo.claveIdempotencia : null })
        setReportando(null)
      } catch (e) {
        if (esSinRespuesta(e)) {
          // Sin respuesta (no llegó, o se cortó por plazo y pudo grabarse): igual que sin señal; la misma clave evita duplicar.
          const cobrado = (r.entrega.cobro?.lineas ?? []).reduce((t, l) => t + (l.monto ?? 0), 0)
          const cuerpo = { ...r.entrega, claveIdempotencia: claveDe(parada.id) }
          guardarEntrega(parada, cuerpo, cobrado, r.fotoRemitoPendiente)
          updateStopStatus(parada.id, { delivered: true, observations: r.entrega.observaciones ?? undefined })
          setLista({ parada, cobrado, piezas: piezasDeParada(parada).total, claveCola: cuerpo.claveIdempotencia })
          setReportando(null)
          reportandoYa.current = false
          return
        }
        const fallo = clasificarFalloEntrega(e)
        if (fallo.tipo === 'claveUsada') olvidarClaveDeParada(usuarioId, usoEntrega(parada.id))
        if (fallo.tipo === 'yaRegistrada') {
          // Un intento anterior ya la registró (quizás con otros datos): manda lo que guardó el servidor.
          olvidarRevisarDeParada(usuarioId, { tipo: 'entrega', hojaDeRutaId: viaje.id, paradaId: parada.id })
          setReportando(null)
          setAviso(fallo.mensaje)
          remota.refetch()
        } else {
          setErrorReporte(fallo.mensaje)
        }
      } finally {
        reportandoYa.current = false
      }
      return
    }
    const cuerpoCon = (claveIdempotencia: string) => ({ entregado: false as const, motivoRechazo: r.motivoRechazo, observaciones: r.observaciones, evidenciaUrl: r.evidenciaUrl, claveIdempotencia })
    // Set inside the try: reading the key writes to the phone and a failure there must still release `reportandoYa`.
    let cuerpo: ReturnType<typeof cuerpoCon> | undefined
    const guardarNoEntrega = (c: ReturnType<typeof cuerpoCon>) => {
      encolarAccion(usuarioId, {
        clave: c.claveIdempotencia, hojaDeRutaId: viaje.id, paradaId: parada.id, clienteNombre: parada.clienteNombre,
        tipo: 'noEntrega', cuerpo: c,
      })
      updateStopStatus(parada.id, { delivered: false, observations: r.observaciones, reason: r.motivoRechazo })
      setGuardado(true)
      setAvisado({ claveCola: c.claveIdempotencia })
      setReportando(null)
    }
    try {
      cuerpo = cuerpoCon(claveAvisoDe(parada.id))
      if (!onlineManager.isOnline()) {
        guardarNoEntrega(cuerpo)
        return
      }
      await reportar.mutateAsync({ hojaDeRutaId: viaje.id, paradaId: parada.id, ...cuerpo })
      olvidarClaveDeParada(usuarioId, usoAviso(parada.id))
      olvidarRevisarDeParada(usuarioId, { tipo: 'noEntrega', hojaDeRutaId: viaje.id, paradaId: parada.id })
      updateStopStatus(parada.id, { delivered: false, observations: r.observaciones, reason: r.motivoRechazo })
      setGuardado(false)
      setAvisado({ claveCola: null })
      setReportando(null)
    } catch (e) {
      if (cuerpo && esSinRespuesta(e)) guardarNoEntrega(cuerpo)
      else {
        // La clave ya quedó con otro cuerpo (o en otra parada): no se reintenta con ella, el error se muestra.
        if ((e as { codigo?: string } | null)?.codigo === 'ClaveIdempotenciaConOtroCuerpo') olvidarClaveDeParada(usuarioId, usoAviso(parada.id))
        setErrorReporte(mensajeDelServidor(e, 'No se pudo reportar la parada.'))
      }
    } finally {
      reportandoYa.current = false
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
      irA(router, volverA as Href, 'replace')
    } catch (e) {
      setFinalizando(false)
      // Un 409 puede ser que la oficina la canceló o la cambió: se vuelve a pedir lo que dice el servidor.
      remota.refetch()
      void invalidarLogistica(qc)
      setAviso(mensajeDelServidor(e, accion === 'iniciar' ? 'No se pudo iniciar el recorrido.' : 'No se pudo cerrar el viaje.'))
    }
  }

  const porcentaje = resumen.total > 0 ? Math.round((resumen.entregadas / resumen.total) * 100) : 0
  // chofer-01-viaje: progreso y total a cobrar del día arriba de la próxima parada.
  const cabecera = (
    <View testID="consola-progreso" style={{ gap: space[2], backgroundColor: c.teal, borderRadius: radii.tarjetaGrande, paddingHorizontal: space[5], paddingVertical: space[4] }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] }}>
        <Text style={{ ...typeScale.seccion, color: c.ink }}>{`${resumen.entregadas} de ${resumen.total} entregadas`}</Text>
        <Text style={{ ...typeScale.secundario, ...importe, color: c.ink }}>{`${porcentaje} %`}</Text>
      </View>
      <Progress value={resumen.entregadas} max={resumen.total} accessibilityLabel="Entregas hechas" sobreColor />
      {/* Lo calcula el servidor; un servidor anterior no lo manda y no se muestra. */}
      {viaje.totalMontoCobrar != null ? (
        <TotalsRow
          label="A cobrar hoy"
          limitarFuente
          importe={viaje.totalMontoCobrar}
          rotuloEstilo={{ ...typeScale.cuerpo, color: c.ink }}
          importeEstilo={{ ...typeScale.destacado, color: c.ink }}
        />
      ) : null}
      <ColaConsola acciones={deEsteViaje} />
      {/* Los km son de la última ruta calculada: sin recalcular serían los del plan anterior. */}
      {viaje.rutaCalculada === true && viaje.distanciaTotalMetros > 0 ? (
        <Text style={{ ...typeScale.secundario, color: c.ink }}>{`Recorrido ${formatDistancia(viaje.distanciaTotalMetros)}`}</Text>
      ) : null}
    </View>
  )
  const avisos = (
    <View style={{ gap: space[2] }}>
      {/* chofer-01-viaje--sin-senal: se sigue trabajando; lo reportado queda en el teléfono y sale solo al volver. */}
      {!enLinea ? (
        <Notice tone="advertencia" title="Sin señal.">Seguí trabajando: se manda solo cuando vuelva.</Notice>
      ) : null}
      {/* MR-04: lo que la cola no pudo leer quedó respaldado en el teléfono, no se perdió en silencio. */}
      {cola.ilegibles > 0 ? (
        <Notice tone="advertencia" testID="aviso-acciones-ilegibles">{`${textoAccionesIlegibles(cola.ilegibles)}. Quedaron guardadas en el teléfono: avisale a la oficina.`}</Notice>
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
      {gps.sinUbicacion ? <Notice tone="info" title="Viaje sin ubicación.">La oficina no ve el camión en el mapa. El viaje sigue igual.</Notice> : null}
      {aviso ? <Notice tone="peligro">{aviso}</Notice> : null}
    </View>
  )

  const motivoSinMandar = [
    esperando > 0 ? `Falta mandar ${esperando} ${esperando === 1 ? 'acción' : 'acciones'}: esperá la señal para cerrar el viaje.` : '',
    enRevision === 1 ? '1 acción para revisar: reintentala o descartala para cerrar el viaje.' : '',
    enRevision > 1 ? `${enRevision} acciones para revisar: reintentalas o descartalas para cerrar el viaje.` : '',
  ].filter(Boolean).join(' ')
  const paradasCobro = paradasCobroDe(viaje)
  // Se puede finalizar con cobros sin resolver (el servidor lo permite): se avisa cuántos y que vuelven a pendientes.
  const avisoCobros = avisoDeFinalizar(paradasCobroSinResolver(paradasCobro))
  // Una parada de solo cobro pendiente no frena el finalizar (contrato S9): solo cuentan las entregas.
  const todasReportadas = (resumen.total > 0 || (paradasCobro?.length ?? 0) > 0) && resumen.hechas === resumen.total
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
            setErrorReporte(null)
            setLlegue({ parada: p, numero: resumen.proxima?.numero ?? 0 })
          }}
          onComoLlegar={(p) => abrir(urlComoLlegar(p.direccion))}
          onLlamar={(p) => abrir(urlLlamar(p.telefono))}
          puedeLlamar={(p) => urlLlamar(p.telefono) !== null}
          onNota={compartirNota}
          notaCargando={notaCargando}
          pie={pie}
        />
        {llegue ? (
          <LlegueParada
            key={llegue.parada.id}
            parada={llegue.parada}
            onLlamarCliente={() => abrir(urlLlamar(llegue.parada.telefono))}
            onVolver={() => setLlegue(null)}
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
            enviando={reportar.isPending || entregar.isPending}
            exigeFotoRemito={viaje.exigeFotoRemitoAlEntregar === true}
            error={errorReporte}
            onCerrar={() => setReportando(null)}
            onConfirmar={confirmarReporte}
          />
        ) : null}
        {lista ? (
          <EntregaLista
            parada={lista.parada}
            cobrado={lista.cobrado}
            piezas={lista.piezas}
            hechas={resumen.entregadas}
            total={resumen.total}
            siguiente={resumen.proxima}
            onSiguiente={() => setLista(null)}
            claveCola={lista.claveCola}
            onTermine={() => {
              setLista(null)
              // Con acciones sin mandar el servidor rechazaría el cierre: el pie muestra cuántas faltan.
              if (sinMandar === 0) setFinalizando(true)
            }}
          />
        ) : null}
        {avisado ? <AvisadoVentas claveCola={avisado.claveCola} onVolver={() => setAvisado(null)} /> : null}
        <BottomSheet visible={finalizando} onClose={() => setFinalizando(false)} accessibilityLabel="Cerrar viaje">
          <Text style={{ ...typeScale.seccion, color: c.text }}>¿Cerrar el viaje?</Text>
          <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>Todas las paradas están reportadas. El viaje queda cerrado.</Text>
          {avisoCobros ? <Notice tone="advertencia" title={avisoCobros.titulo}>{avisoCobros.detalle}</Notice> : null}
          <Button label={avisoCobros ? 'Cerrar igual' : 'Cerrar viaje'} loading={finalizar.isPending} onPress={() => accionViaje('finalizar')} />
          <Button label="Cancelar" variant="secundario" onPress={() => setFinalizando(false)} />
        </BottomSheet>
        <PermisoGps visible={gps.preguntar} onAceptar={gps.aceptar} onRechazar={gps.rechazar} />
      </View>
    </RequirePermission>
  )
}
