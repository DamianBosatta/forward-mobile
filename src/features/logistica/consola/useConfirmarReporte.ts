import { useRef } from 'react'
import { onlineManager } from '@tanstack/react-query'
import { esSinRespuesta } from '@/core/api/errores'
import { useEntregarParada, useReportarParada } from '@/libs/api-client'
import type { ParadaDto } from '@/libs/api-client/types'
import type { CuerpoEntregaParada } from '@/libs/api-client/logistica'
import { nuevaClaveIdempotencia } from '@/core/utils/idempotencia'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { claveDeParada, encolarAccion, leerCola, olvidarClaveDeParada, olvidarRevisarDeParada, resuelveParada, usoAviso, usoEntrega, useSaleDetras } from '@/features/logistica/cola'
import { useHojaRutaGuardada } from '@/features/logistica/store/hojaRutaGuardada.store'
import { clasificarFalloEntrega } from './entrega'
import { piezasDeParada } from './piezasParada'
import type { Resultado, ReporteParada } from './ReportarParada'

/** La entrega que acaba de quedar registrada (lámina chofer-06). */
export interface EntregaRegistrada { parada: ParadaDto; cobrado: number; piezas: number; claveCola: string | null }

/** Lo que la pantalla le presta al reporte: el estado que muestra y cómo cambiarlo. */
export interface ContextoDeReporte {
  usuarioId: string
  /** El viaje abierto; sin él no hay nada que reportar. */
  hojaId: string | undefined
  /** La parada que se está reportando (la abre "¡Llegué!"). */
  reportando: { parada: ParadaDto; numero: number; resultado: Resultado } | null
  setReportando: (v: null) => void
  setErrorReporte: (v: string | null) => void
  setLista: (v: EntregaRegistrada) => void
  setGuardado: (v: boolean) => void
  setAvisado: (v: { claveCola: string | null }) => void
  setAviso: (v: string | null) => void
  /** Vuelve a pedir la hoja al servidor (cuando un intento anterior ya había registrado la entrega). */
  alRefrescarHoja: () => void
}

/**
 * MA-02: lo que hace "Confirmar" en el reporte de una parada, sacado de la consola del chofer sin cambiar nada de
 * lo que hace: decide entre mandar directo o dejar en la cola del teléfono (sin señal, sin respuesta, con la foto
 * del remito todavía local o con entregas esperando detrás), arma la clave de idempotencia (la misma en cada
 * reintento, guardada en el teléfono) y clasifica el fallo.
 */
export function useConfirmarReporte(ctx: ContextoDeReporte) {
  const { usuarioId, hojaId, reportando, setReportando, setErrorReporte, setLista, setGuardado, setAvisado, setAviso, alRefrescarHoja } = ctx
  const updateStopStatus = useHojaRutaGuardada((s) => s.updateStopStatus)
  const reportar = useReportarParada()
  const entregar = useEntregarParada()
  // Una clave por parada, la misma en cada reintento (también si se cierra y reabre la entrega o la app):
  // si la respuesta se perdió, el servidor contesta lo que ya registró en vez de cargarlo dos veces.
  // Stored on the phone, not in memory (RED-08), so it also survives an app restart.
  const claveDe = (paradaId: string) => claveDeParada(usuarioId, usoEntrega(paradaId))
  // Aviso "No pude entregar": una clave por intento de reporte, la misma en cada reintento (misma regla que la entrega).
  const claveAvisoDe = (paradaId: string) => claveDeParada(usuarioId, usoAviso(paradaId))
  // Guarda síncrona: un doble toque llega antes de que `isPending` se vea en pantalla.
  const reportandoYa = useRef(false)
  // Lo que esa parada tenía esperando (una llegada, un "Volver más tarde") sale antes que el reporte.
  const { ordenando, vaDetras } = useSaleDetras(usuarioId)

  const guardarEntrega = (hojaDeRutaId: string, parada: ParadaDto, cuerpo: CuerpoEntregaParada, cobrado: number, fotoRemitoPendiente?: string) =>
    encolarAccion(usuarioId, {
      clave: cuerpo.claveIdempotencia ?? nuevaClaveIdempotencia(), hojaDeRutaId: hojaDeRutaId, paradaId: parada.id, clienteNombre: parada.clienteNombre,
      tipo: 'entrega', cuerpo, cobrado, conDevolucion: !!cuerpo.devolucion, ...(fotoRemitoPendiente ? { fotoRemitoPendiente } : {}),
    })

  const confirmar = async (r: ReporteParada) => {
    if (!reportando || !hojaId || reportandoYa.current) return
    const hojaDeRutaId: string = hojaId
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
        // Una llegada o un "Volver más tarde" de esta parada sale antes (`vaDetras`); los de otras paradas no la retienen.
        // MR-05: con la foto del remito todavía en el teléfono también se encola: la cola la sube y después manda la entrega.
        const guardada = !!r.fotoRemitoPendiente || !onlineManager.isOnline() || leerCola(usuarioId).some((a) => resuelveParada(a) && a.estado.tipo === 'esperando')
          || await vaDetras(parada.id)
        if (guardada) guardarEntrega(hojaDeRutaId, parada, cuerpo, cobrado, r.fotoRemitoPendiente)
        else {
          await entregar.mutateAsync({ hojaDeRutaId: hojaDeRutaId, paradaId: parada.id, cuerpo })
          olvidarClaveDeParada(usuarioId, usoEntrega(parada.id))
          // The server has it now: whatever of this stop was left for review is stale (RED-01).
          olvidarRevisarDeParada(usuarioId, { tipo: 'entrega', hojaDeRutaId: hojaDeRutaId, paradaId: parada.id })
        }
        updateStopStatus(parada.id, { delivered: true, observations: r.entrega.observaciones ?? undefined })
        setLista({ parada, cobrado, piezas, claveCola: guardada ? cuerpo.claveIdempotencia : null })
        setReportando(null)
      } catch (e) {
        if (esSinRespuesta(e)) {
          // Sin respuesta (no llegó, o se cortó por plazo y pudo grabarse): igual que sin señal; la misma clave evita duplicar.
          const cobrado = (r.entrega.cobro?.lineas ?? []).reduce((t, l) => t + (l.monto ?? 0), 0)
          const cuerpo = { ...r.entrega, claveIdempotencia: claveDe(parada.id) }
          guardarEntrega(hojaDeRutaId, parada, cuerpo, cobrado, r.fotoRemitoPendiente)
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
          olvidarRevisarDeParada(usuarioId, { tipo: 'entrega', hojaDeRutaId: hojaDeRutaId, paradaId: parada.id })
          setReportando(null)
          setAviso(fallo.mensaje)
          alRefrescarHoja()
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
        clave: c.claveIdempotencia, hojaDeRutaId: hojaDeRutaId, paradaId: parada.id, clienteNombre: parada.clienteNombre,
        tipo: 'noEntrega', cuerpo: c,
      })
      updateStopStatus(parada.id, { delivered: false, observations: r.observaciones, reason: r.motivoRechazo })
      setGuardado(true)
      setAvisado({ claveCola: c.claveIdempotencia })
      setReportando(null)
    }
    try {
      cuerpo = cuerpoCon(claveAvisoDe(parada.id))
      if (!onlineManager.isOnline() || await vaDetras(parada.id)) {
        guardarNoEntrega(cuerpo)
        return
      }
      await reportar.mutateAsync({ hojaDeRutaId: hojaDeRutaId, paradaId: parada.id, ...cuerpo })
      olvidarClaveDeParada(usuarioId, usoAviso(parada.id))
      olvidarRevisarDeParada(usuarioId, { tipo: 'noEntrega', hojaDeRutaId: hojaDeRutaId, paradaId: parada.id })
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

  return { confirmar, enviando: ordenando || reportar.isPending || entregar.isPending }
}
