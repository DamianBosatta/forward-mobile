import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import { ventasKeys } from '@/libs/api-client/ventas'
import type { components } from '@/libs/api-client/generated/schema'
import { useDiasEntrega, useFeriados } from '@/libs/api-client/configuracion'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { METODO_ENTREGA, requiereFechaEntrega, type MetodoEntregaValue } from '@/features/ventas/lib/venta-form-retiro'
import { diaArgentina } from '@/core/utils/fecha'
import type { TipoDocumento } from '@/features/clientes/components/SeleccionarClienteSheet'
import { fechaEntregaPorDefecto, tiraDeDias } from '../lib/calendario'
import { leerNumero, mostrarNumero } from '@/core/utils/numero'
import { useSocio } from '@/libs/api-client/socios'
import { resolverCondicionPagoVenta, type CondicionPagoDto } from '@/features/clientes/lib/condicionesPago'
import type { Cabecera } from '../lib/payload'
import { puedeVentaDirecta } from '../lib/ventaDirecta'
import { useDireccionEntregaVenta } from './useDireccionEntregaVenta'
import type { VentaCargada } from '../lib/hidratar'

/**
 * Estado de la pestaña Cabecera (plan 9 §2.1). La fecha arranca en la que propone el servidor al
 * crear una venta sin fecha (primer día hábil desde mañana, días de entrega + feriados; ver
 * `fechaEntregaPorDefecto`) hasta que el vendedor elija otra; el retiro en el local (sin venta directa)
 * también lleva fecha, propone hoy y su tira arranca hoy; logística también ofrece hoy en la tira, a mano. Sin calendario (cargando o con
 * error) no se propone ninguna: no se adivina un día hábil.
 */
export function useCabeceraVenta(tipo: TipoDocumento, pedirDefectoConFactura = true, clienteId?: string, esAlta = true) {
  // Condición de pago (Se elige en cada venta): la del cliente por defecto; al editar, la guardada hasta que se cambie.
  const socio = useSocio(clienteId ?? '')
  // Adónde va la venta (S2): las direcciones del cliente, con la principal elegida de entrada (S9).
  const direccion = useDireccionEntregaVenta(clienteId)
  const [condicionElegida, setCondicionElegida] = useState<CondicionPagoDto | undefined>(undefined)
  const [condicionGuardada, setCondicionGuardada] = useState<CondicionPagoDto | null>(null)
  const [metodoEntrega, setMetodo] = useState<MetodoEntregaValue>(METODO_ENTREGA.Logistica)
  const [fechaElegida, setFecha] = useState<string | null>(null)
  // Al editar una venta sin fecha guardada no se propone ninguna: queda vacía hasta que el vendedor elija.
  const [proponer, setProponer] = useState(true)
  const [fleteTexto, setFleteTexto] = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [cesionTexto, setCesionTexto] = useState('')
  // Con factura (venta-form.tsx de la web): nace con el default de ventas; lo elegido gana; sin default no hay valor.
  const [conFacturaElegido, setConFactura] = useState<boolean | null>(null)
  const conFacturaDefecto = useQuery({
    queryKey: [...ventasKeys.all, 'con-factura-por-defecto'] as const,
    queryFn: () => api.get<components['schemas']['VentaConFacturaPorDefectoDto']>('/api/v1/Ventas/con-factura-por-defecto'),
    staleTime: 60_000,
    // Como la web (venta-form.tsx:275): al editar el tilde sale de la venta y no se pide el default.
    enabled: pedirDefectoConFactura,
  })
  const conFactura = conFacturaElegido ?? conFacturaDefecto.data?.ventaConFacturaPorDefecto
  const [ahora] = useState(() => Date.now())
  const dias = useDiasEntrega()
  const feriados = useFeriados(diaArgentina(ahora))
  // Con datos en caché el calendario sirve aunque falle un refetch de fondo.
  const calendarioListo = dias.data !== undefined && feriados.data !== undefined
  const calendario = useMemo(() => ({ dias: dias.data ?? null, feriados: feriados.data ?? [] }), [dias.data, feriados.data])
  // El servidor acepta hoy como día de entrega (Venta.ValidarDiaDeEntrega solo rechaza el pasado y los días sin entregas).
  // El retiro propone hoy; logística propone mañana pero ofrece hoy a mano en la tira; expreso sigue desde mañana.
  const ofreceHoy = metodoEntrega !== METODO_ENTREGA.Expreso
  const desdePropuesta = metodoEntrega === METODO_ENTREGA.RetiroEnLocal ? 0 : 1
  const tira = useMemo(() => tiraDeDias(ahora, calendario, 14, ofreceHoy ? 0 : 1), [ahora, calendario, ofreceHoy])
  const propuesta = useMemo(() => (calendarioListo ? fechaEntregaPorDefecto(ahora, calendario, desdePropuesta) : null), [ahora, calendario, calendarioListo, desdePropuesta])
  // Al pasar a expreso, "hoy" (que expreso no ofrece) no queda elegido: se propone la fecha de siempre.
  const setMetodoEntrega = (m: MetodoEntregaValue) => {
    setMetodo(m)
    if (m === METODO_ENTREGA.Expreso && fechaElegida === diaArgentina(ahora)) setFecha(null)
  }
  const user = useAuthStore((s) => s.user)
  // Venta directa: solo quien opera caja, solo el alta de un Pedido (nunca al editar ni en un Presupuesto).
  const [directaElegida, setDirectaElegida] = useState(false)
  const directaVisible = tipo === 'Pedido' && esAlta && puedeVentaDirecta(user?.permissions)
  const directa = directaVisible && directaElegida

  const fleteLeido = fleteTexto.trim() ? leerNumero(fleteTexto) : 0
  const fleteInvalido = fleteLeido === null
  // Cesión (D7): solo el propio vendedor con comisión activa, solo en Pedido; entre la mitad y
  // menos que su comisión. El servidor la vuelve a validar y la manda siempre a autorización.
  const comision = user?.comisionActiva ? (user.porcentajeComision ?? 0) : 0
  const puedeCeder = tipo === 'Pedido' && comision > 0
  const cesionLeida = cesionTexto.trim() ? leerNumero(cesionTexto) : null
  const cesionError = !puedeCeder || !cesionTexto.trim() ? null
    : cesionLeida === null || cesionLeida < comision / 2 || cesionLeida >= comision
      ? `Podés ceder desde ${mostrarNumero(comision / 2)} % hasta menos de ${mostrarNumero(comision)} %.` : null

  const condicion = resolverCondicionPagoVenta({ lista: socio.data?.condicionesPagoCliente, guardada: condicionGuardada, elegida: condicionElegida })
  const cabecera: Cabecera = {
    metodoEntrega: directa ? METODO_ENTREGA.RetiroEnLocal : metodoEntrega,
    fecha: directa ? null : fechaElegida ?? (proponer ? propuesta : null),
    flete: !directa && metodoEntrega === METODO_ENTREGA.Logistica && fleteLeido !== null ? fleteLeido : 0,
    observaciones,
    conFactura,
    condicionPago: condicion.paraEnviar,
    ...(directa ? { entregaInmediata: true } : {}),
    // El retiro en el local no lleva dirección de entrega: no se elige ni viaja.
    ...(!directa && metodoEntrega !== METODO_ENTREGA.RetiroEnLocal && direccion.id ? { direccionEntregaId: direccion.id } : {}),
  }
  const ventaDirecta = {
    visible: directaVisible,
    activa: directa,
    set: (si: boolean) => { setDirectaElegida(si); setMetodo(si ? METODO_ENTREGA.RetiroEnLocal : METODO_ENTREGA.Logistica) },
  }
  /** Carga la cabecera de una venta del servidor; sin fecha, `proponerFecha` decide si se propone la del servidor. */
  const hidratar = (h: VentaCargada['cabecera'], proponerFecha = true, conFacturaDeLaVenta = false) => {
    setProponer(proponerFecha)
    setMetodo(h.metodoEntrega)
    setFecha(h.fecha)
    setFleteTexto(h.flete > 0 ? mostrarNumero(h.flete) : '')
    setObservaciones(h.observaciones)
    // Editar y retomar traen el tilde de la venta (web: setConFacturaElegido(hydration.conFactura)); duplicar parte del default.
    if (conFacturaDeLaVenta) setConFactura(h.conFactura)
    // Editar: la guardada es la base y solo viaja si se cambia. Retomar o duplicar: parte de la que tenía.
    setCondicionGuardada(conFacturaDeLaVenta ? h.condicionPago ?? null : null)
    setCondicionElegida(conFacturaDeLaVenta ? undefined : h.condicionPago)
    direccion.hidratar(h.direccionEntregaId)
  }
  return {
    cabecera, tira, hidratar, setConFactura, ventaDirecta, direccion,
    condicion: { opciones: condicion.opciones, vigente: condicion.vigente, elegir: setCondicionElegida, cargando: socio.isLoading,
      // Pedido y Presupuesto eligen la condición; el Presupuesto la guarda en el autoguardado del borrador.
      visible: true },
    calendarioError: (dias.isError && dias.data === undefined) || (feriados.isError && feriados.data === undefined),
    reintentarCalendario: () => { if (dias.isError) void dias.refetch(); if (feriados.isError) void feriados.refetch() }, setMetodoEntrega, setFecha, fleteTexto, setFleteTexto, fleteInvalido, observaciones, setObservaciones,
    comision, puedeCeder, cesionTexto, setCesionTexto, cesionError,
    porcentajeCedido: puedeCeder && !cesionError && cesionLeida ? cesionLeida : undefined,
  }
}

export type CabeceraVentaEstado = ReturnType<typeof useCabeceraVenta>
