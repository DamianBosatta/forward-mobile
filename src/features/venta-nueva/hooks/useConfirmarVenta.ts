import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { avisar } from '@/core/avisos/avisar'
import { useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '@/core/api/client'
import { CATALOGO_DE_ERRORES } from '@/libs/api-client/generated/codigos-error'
import { esError, esSinRespuesta, mensajeDeError, totalCambiadoDe } from '@/core/api/errores'
import { SIN_SENAL_DIRECTA, mensajeDeErrorVentaDirecta } from '../lib/ventaDirecta'
import type { VentaActionResponseDto, VentaDetalleDto } from '@/libs/api-client/types'
import { useAuthStore } from '@/core/auth/store/auth.store'
import type { ClienteNombrable } from '@/core/utils/cliente'
import { encolarSiFaltaSenal, llevaIva, loQueVio, totalVisto } from '@/features/venta-sin-senal'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { aAlta, aAutoguardado, errorDeAltaVenta, type Cabecera } from '../lib/payload'
import { exigirJornada } from '@/features/jornada/lib/exigirJornada'
import { conClave, crearIntento, nuevaClaveIdempotencia } from '@/core/utils/idempotencia'
import { claveDeVenta, soltarClaveDeVenta, tieneClaveDeVenta, ventaDelCarrito } from '../lib/claveDeVenta'
import { ventaDelConflicto, yaExistia } from '../lib/ventaExistente'
import { marcarConvertido, olvidarVentaEnCurso } from '../lib/ventaEnCurso'
import { motivosAutorizacion } from '../lib/motivosAutorizacion'
import { esEstadoVenta } from '@/core/constants/estados'
import type { LineaCarrito } from '../lib/carrito'
import { useDepositoDeVenta } from './useDepositoDeVenta'
import type { useBorradorVenta } from './useBorradorVenta'
import { invalidarPorCambioDeVenta } from '@/libs/api-client/invalidaciones'
import { dejarMensajeDeVenta } from '../lib/mensajeDeGuardada'
import type { TotalConIva } from '../lib/totalConIva'
import { ERROR_IVA, MOTIVO_CALCULANDO_IVA } from '../components/TotalConIvaVista'
import { formatImporte } from '@/core/ui/fw'

/** Una clave por intento de guardar la edición de una venta: el reintento o el doble toque manda la misma (ver `crearIntento`). */
const intentoEdicion = crearIntento()
/** Una clave por intento de guardar el presupuesto: el reintento tras un corte o un error del servidor repite la misma. */
const intentoPresupuesto = crearIntento()

interface Datos {
  clienteId: string
  /** Para mostrarlo en Pendientes si la venta queda en el teléfono (V9). */
  cliente?: ClienteNombrable | null
  esPedido: boolean
  lineas: LineaCarrito[]
  descuentoGeneral: number
  cabecera: Cabecera
  porcentajeCedido?: number
  borrador: ReturnType<typeof useBorradorVenta>
  /** Lo de la pantalla (carrito, aviso de salida, montarla de cero). No se llama si la respuesta llega con la pantalla ya ida. */
  alGuardar: () => void
  /** Editar una venta existente: PUT /Ventas/{id} con su versión, sin borrador. */
  edicion?: { ventaId: string; version: number } | null
  /** Con factura: lo que el servidor calculó para esta misma venta. Solo el alta lo usa (`totalEsperado`); editar y convertir no. */
  totalConIva?: TotalConIva
  /** El servidor dijo que el total cambió (409): la pantalla vuelve a pedir el cálculo. */
  alCambiarElTotal?: () => void
}

/**
 * Estado y motivos que el servidor nuevo manda en la respuesta del alta (forward-system #916), leídos de la venta
 * grabada. Sin `estado` es el servidor viejo; un pedido por autorizar sin sus motivos tampoco alcanza: se lee la venta.
 */
const resultadoDelAlta = (r: VentaActionResponseDto) => {
  if (typeof r.estado !== 'number') return null
  if (esEstadoVenta(r.estado, 'PendienteAutorizacion') && typeof r.motivoPendienteAutorizacion !== 'number') return null
  return { estado: r.estado, motivos: r.motivoPendienteAutorizacion }
}
/**
 * 409 `Duplicado` por la restricción única (ErrorHandlerMiddleware, 23505): otro intento con la misma clave
 * se estaba grabando. Los demás 409 (clave foránea, concurrencia) llevan otro código y no son eso.
 */
const claveEnCurso = (e: unknown) => esError(e, 'Duplicado')
const CON_LO_DE_ANTES = 'El pedido ya se había grabado con lo de antes. Revisalo y editalo si cambiaste algo.'
const SIN_REEMPLAZO = 'El borrador se descartó y no pudimos crear otro. Lo cargado sigue en pantalla: probá de nuevo.'
/** En lugar de un cuerpo que quedó sin respuesta, cuando no se sabe cuál fue: no es igual a ninguno. */
const CUERPO_DESCONOCIDO = ''
const CLAVE_EN_CURSO = 'Este pedido ya se estaba grabando. Tocá Confirmar de nuevo para ver cómo quedó: no se va a duplicar.'

/**
 * Confirmar (plan 9 §2.1, igual que la web). Presupuesto: el borrador autoguardado YA es el
 * presupuesto → POST /Ventas/{id}/guardar-presupuesto. Pedido: POST /Ventas con una clave de
 * idempotencia por alta (un doble toque o un reintento sin señal no duplica el pedido) y con el id de
 * su borrador, que el servidor cierra al grabarla: un borrador se vende una sola vez, aunque llegue con otra clave. La clave es de la venta y queda en el teléfono (`lib/claveDeVenta.ts`, S8): se reusa aunque se edite
 * o se cierre la app, hasta que la venta se graba o pasa a la cola. Un rechazo (4xx) no la suelta: el servidor no guarda los
 * fallos, así que repetirla es seguro, y un intento anterior sin respuesta pudo haberse grabado. Un pedido duplicado es peor
 * que perder ediciones. Con la misma clave el servidor devuelve la venta que ya existe; si el pedido
 * cambió desde un intento sin respuesta, se avisa y se lleva a esa venta para revisarla. El servidor
 * nuevo lo dice con un 409 con código y la venta en `data`; el viejo (o los campos que no compara)
 * con el 200 «ya había sido creada», que se cruza con los intentos sin respuesta. Lo que decide el servidor (guardado o por autorizar y por qué) se muestra.
 */
export function useConfirmarVenta(d: Datos) {
  const router = useRouter()
  const qc = useQueryClient()
  const usuarioId = useAuthStore((s) => s.user?.id)
  const depositoId = useDepositoDeVenta()
  // Por clave mandada desde esta pantalla, los cuerpos (sin la clave) que quedaron sin respuesta: alguno pudo grabarse.
  const mandadas = useRef(new Map<string, Set<string>>())
  // Qué venta es si `borrador` no lo dice.
  const otraVenta = useRef('')
  const [enviando, setEnviando] = useState(false)
  // El estado no alcanza como guardia: dos toques antes del re-render leen el mismo `enviando`.
  const enVuelo = useRef(false)
  const [error, setError] = useState<string | null>(null)
  // La respuesta puede llegar cuando esta pantalla ya no está y el carrito es de otra venta: lo de la pantalla y la
  // navegación no se tocan. Lo de ESTA venta (cola, clave, borrador, puntero) se cierra igual, por su identidad.
  const enPantalla = useRef(true)
  useEffect(() => {
    enPantalla.current = true
    return () => { enPantalla.current = false }
  }, [])
  /** Cierra la venta que acaba de quedar grabada o en la cola. `borradorId`: el suyo, si tenía. */
  const cerrarVenta = (borradorId: string | undefined) => {
    d.borrador.cerrar()
    if (borradorId) olvidarVentaEnCurso(borradorId)
    if (enPantalla.current) d.alGuardar()
  }
  async function enviar() {
    const { borrador: b } = d
    let claveDelAlta: string | null = null
    // El borrador de esta venta cuando ya se lo soltó (`descartarSinEsperar`).
    let borradorDeLaVenta: string | undefined
    let r: VentaActionResponseDto
    // Lo que hay que decir cuando la venta ya existía y lo de la pantalla no está en ella: le gana a cualquier otro mensaje.
    let yaHabiaVenta: string | null = null
    if (d.edicion) {
      // Igual que la web (buildUpdateVentaPayload): la cesión viaja solo si se cambió; ausente = no tocar.
      const ventaId = d.edicion.ventaId
      r = await conClave(intentoEdicion, {
        ...aAutoguardado(d.lineas, d.descuentoGeneral, d.cabecera), id: d.edicion.ventaId, version: d.edicion.version,
        ...(d.esPedido && d.porcentajeCedido ? { porcentajeComisionCedido: d.porcentajeCedido } : {}),
        // buildUpdateVentaPayload de la web: el tilde viaja si ya tiene valor; ausente = no tocar.
        ...(d.cabecera.conFactura !== undefined ? { conFactura: d.cabecera.conFactura } : {}),
        // Solo si el vendedor la cambió; ausente = el servidor conserva la que tiene.
        ...(d.cabecera.condicionPago ? { condicionPago: d.cabecera.condicionPago } : {}),
      }, (cuerpo) => api.put<VentaActionResponseDto>(`/api/v1/Ventas/${ventaId}`, cuerpo))
    } else if (!d.esPedido && b.borrador) {
      const ventaId = b.borrador.id
      const guardar = (id: string, version: number) => conClave(intentoPresupuesto, { ventaId: id, version }, (cuerpo) =>
        api.post<VentaActionResponseDto>(`/api/v1/Ventas/${id}/guardar-presupuesto`, cuerpo))
      try {
        r = await guardar(ventaId, await b.flush())
      } catch (e) {
        // El borrador se descartó desde otro lado: se guarda el que lo reemplaza, con lo que hay en pantalla.
        if (!esError(e, 'VentaBorradorDescartado')) throw e
        const nuevo = await b.reemplazoDe(ventaId)
        if (!nuevo) throw new Error(SIN_REEMPLAZO)
        r = await guardar(nuevo.id, nuevo.version)
      }
    } else {
      const cuerpo = (claveIdempotencia: string) => aAlta(d.lineas, d.descuentoGeneral, d.cabecera, {
        clienteId: d.clienteId, depositoId, esPedido: d.esPedido, claveIdempotencia,
        porcentajeComisionCedido: d.porcentajeCedido,
      })
      const invalido = errorDeAltaVenta(cuerpo(''))
      if (invalido) throw new Error(invalido)
      // Sin el borrador: no es parte de lo que se vende (el servidor tampoco lo compara) y puede nacer o cambiar entre dos intentos.
      const firma = JSON.stringify(cuerpo(''))
      const conBorrador = () => {
        const id = b.idVigente?.()
        return id ? { borradorId: id } : {}
      }
      const enviado = b.idVigente?.()
      // Con factura se manda el total que el servidor calculó para esta venta. Sin él (sin señal o sin total) se manda el neto que
      // vio el vendedor: el servidor la graba solo si no suma IVA, o contesta 409 TotalCambiado. Nunca va sin total.
      const t = d.totalConIva
      if (t?.estado === 'calculando') throw new Error(MOTIVO_CALCULANDO_IVA)
      if (t?.estado === 'error' && !t.sinSenal) throw new Error(ERROR_IVA)
      const visto = loQueVio(d.lineas, d.descuentoGeneral, d.cabecera.flete)
      const totalEsperado = t?.estado === 'listo' && t.total !== null ? { totalEsperado: t.total }
        : llevaIva(d.cabecera) ? { totalEsperado: totalVisto(visto) } : {}
      otraVenta.current ||= ventaDelCarrito(nuevaClaveIdempotencia())
      const venta = b.ventaDeAhora?.() ?? otraVenta.current
      const yaTeniaClave = tieneClaveDeVenta(venta)
      // Recién acá, con la venta lista para salir (antes no se mandó nada): queda guardada en el teléfono antes de mandarla.
      const clave = claveDeVenta(venta)
      claveDelAlta = clave
      const deAntes = mandadas.current.get(clave)
      // La clave es de antes de esta pantalla (se cerró la app): lo que se mandó con ella no se sabe, y eso vale para todos los intentos de acá.
      const sinRespuesta = deAntes ?? new Set<string>(yaTeniaClave ? [CUERPO_DESCONOCIDO] : [])
      mandadas.current.set(clave, sinRespuesta)
      let yaDescartado: string | undefined
      try {
        r = await api.post<VentaActionResponseDto>('/api/v1/Ventas', { ...cuerpo(clave), ...totalEsperado, ...conBorrador() })
        // El servidor cerró el borrador en la misma operación, salvo que haya devuelto la de un intento anterior.
        if (!yaExistia(r)) yaDescartado = enviado
        // Grabada por un intento anterior con otro cuerpo: las ediciones de después no están en la venta.
        // Si no salió de esta pantalla (se cerró la app en el medio) no se sabe qué llevaba: se avisa igual.
        if (yaExistia(r) && (!deAntes || [...sinRespuesta].some((f) => f !== firma))) yaHabiaVenta = CON_LO_DE_ANTES
      } catch (e) {
        const cambio = totalCambiadoDe(e)
        if (cambio) {
          d.alCambiarElTotal?.()
          throw new Error(cambio.total !== null
            ? `El total cambió: ahora es ${formatImporte(cambio.total)}. Revisalo y confirmá de nuevo.`
            : 'El total cambió. Revisalo y confirmá de nuevo.')
        }
        const convertida = ventaDelConflicto(e, 'BorradorYaConvertido')
        if (enviado && esError(e, 'BorradorYaConvertido')) {
          // Desde acá no nace otro borrador en lugar de este: lo mismo saldría dos veces.
          marcarConvertido(enviado)
          // No dijo cuál es: queda el mensaje del servidor en pantalla, que manda a buscarla en Ventas.
          if (!convertida) throw e
          yaDescartado = enviado
        }
        const grabada = convertida ?? ventaDelConflicto(e, 'ClaveIdempotenciaConOtroCuerpo')
        if (!grabada) {
          // Sin respuesta: no llegó (red) o un gateway cortó (5xx); el alta pudo haberse grabado igual.
          if (!(e instanceof ApiError) || e.status >= 500) sinRespuesta.add(firma)
          // Sin señal (V9): la venta queda en el teléfono con esta misma clave y se manda sola al volver la red.
          const enCola = encolarSiFaltaSenal(usuarioId, e, { alta: { ...cuerpo(clave), ...totalEsperado, ...conBorrador() }, cliente: d.cliente ?? {}, visto, ...b.paraLaCola() })
          if (enCola) {
            cerrarVenta(b.idVigente?.())
            // Recién acá: la cola ya la tiene guardada con la venta.
            soltarClaveDeVenta(clave)
            avisar('Sin respuesta del servidor', 'La venta queda en el teléfono y se manda sola apenas se pueda. La ves en Pendientes.')
            if (enPantalla.current) router.replace('/(tabs)/ventas' as never)
            return
          }
          // Venta directa sin señal: no se encola. Con la misma clave, el reintento no duplica.
          if (d.cabecera.entregaInmediata && esSinRespuesta(e)) throw new Error(SIN_SENAL_DIRECTA)
          // La clave sigue siendo la misma: el reintento devuelve la venta o el 409 con código.
          if (claveEnCurso(e)) throw new Error(CLAVE_EN_CURSO)
          throw e
        }
        r = grabada
        yaHabiaVenta = convertida
          ? `${mensajeDeError(e, CATALOGO_DE_ERRORES.BorradorYaConvertido.mensaje)} Lo que cargaste recién no se grabó.`
          : CON_LO_DE_ANTES
      }
      if (enviado) marcarConvertido(enviado)
      borradorDeLaVenta = b.idVigente?.()
      // La venta ya existe: se suelta su borrador y, si no lo cerró el servidor, se borra en segundo plano sin demorar la confirmación.
      b.descartarSinEsperar(yaDescartado)
    }
    // Reintento idéntico: el texto del servidor («…clave de idempotencia (operación repetida)») es técnico.
    let mensaje = yaExistia(r) ? 'El pedido ya estaba grabado.' : r.message
    if (d.esPedido && !yaHabiaVenta) {
      // Servidor nuevo: el alta ya dice cómo quedó. Viejo (o editar): se lee la venta, como antes.
      const resultado = resultadoDelAlta(r)
        ?? await api.get<VentaDetalleDto>(`/api/v1/Ventas/${r.ventaId}`)
          .then((detalle) => ({ estado: detalle.venta.estado, motivos: detalle.venta.motivoPendienteAutorizacion }))
          .catch(() => null)
      const motivos = motivosAutorizacion(resultado?.motivos)
      if (esEstadoVenta(resultado?.estado, 'PendienteAutorizacion') && motivos.length) {
        mensaje = `Quedó por autorizar porque ${motivos.join(', ')}. Te avisamos cuando lo resuelvan.`
      }
    }
    if (yaHabiaVenta) mensaje = yaHabiaVenta
    void invalidarPorCambioDeVenta(qc)
    // No es una mutación de react-query: la regla central también refresca Inicio.
    // La venta ya está guardada: vaciar el carrito no puede disparar un PUT con items=[] al borrador.
    cerrarVenta(borradorDeLaVenta ?? b.idVigente?.())
    // Al final: si la app se cierra antes de llegar acá, el borrador vuelve con su clave.
    if (claveDelAlta) soltarClaveDeVenta(claveDelAlta)
    if (!enPantalla.current) {
      // Sin sacarlo de donde está: se le dice, si sigue la misma persona.
      if (useAuthStore.getState().user?.id === usuarioId) avisar('La venta anterior quedó guardada', mensaje ?? '')
      return
    }
    // Lámina Guardada: el resumen, lo que dijo el servidor y las acciones (compartir, convertir, agendar, anular).
    router.replace({ pathname: '/(tabs)/ventas/guardada', params: { id: r.ventaId, aviso: mensaje ? dejarMensajeDeVenta(r.ventaId, mensaje) : undefined } } as never)
  }

  async function confirmar() {
    if (enVuelo.current) return
    // Grabar un pedido (o una venta directa) pide la jornada iniciada (S1); un presupuesto o editar una venta que ya existe, no.
    if (d.esPedido && !d.edicion && !exigirJornada()) return
    enVuelo.current = true
    setEnviando(true)
    setError(null)
    try {
      await enviar()
    } catch (e) {
      setError((d.cabecera.entregaInmediata && mensajeDeErrorVentaDirecta(e)) || mensajeDelServidor(e, 'No se pudo guardar la venta.'))
    } finally {
      enVuelo.current = false
      setEnviando(false)
    }
  }

  return { confirmar, enviando, error }
}
