import { ErrorDeConsulta } from '@/core/ui/estados'
import { useSinSenalParaAbrir } from '@/core/network/sinConexion'
import React from 'react'
import { esRetiroEnLocal, etiquetaMetodo } from '@/core/utils/metodoEntrega'
import { ActivityIndicator, Linking, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { PressableFx } from '@/core/ui/fw/PressableFx'
import { esChipHecho } from '@/core/ui/fw/DocumentCard'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { AvisoPagadoAlChofer, Notice, StatusChip, TopBar, TotalsRow, chipForEstado, formatImporte, pesoRegular, useInsetInferior } from '@/core/ui/fw'
import { usePermissions } from '@/core/auth/RequirePermission'
import { esEstadoVenta } from '@/core/constants/estados'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useComisionSimulacionVenta, useVenta, useVentaPagos } from '@/libs/api-client/ventas'
import { useSocio } from '@/libs/api-client/socios'
import type { components } from '@/libs/api-client/generated/schema'
import { direccionDeEntrega, nombreDelCliente, textoCondicionPago } from '@/core/utils/cliente'
import { urlLlamar } from '@/features/clientes/lib/contacto'
import { motivosAutorizacion } from '@/features/venta-nueva/lib/motivosAutorizacion'
import { mostrarNumero } from '@/features/venta-nueva/lib/linea'
import { codigoDeVenta, tipoDeVenta } from '@/features/venta-nueva/lib/ventaGuardada'
import { accionesDeVenta, avisoPresupuesto } from '../lib/accionesVenta'
import { cobroDeLaVenta } from '../lib/cobro'
import { diaDeEntregaCorto } from '../lib/entrega'
import { pasosDeLaVenta } from '../lib/lineaDeTiempo'
import { horaDe, tituloDelDia } from '../lib/agruparPorDia'
import { AccionesDeVenta, BarraDeLaVenta } from './AccionesDeVenta'
import { LineasDeLaVenta } from './LineasDeLaVenta'
import { VentaRechazada } from './VentaRechazada'

type Pagos = components['schemas']['VentaPagosDto']
type Simulacion = components['schemas']['SimulacionComisionDto']

interface Props {
  id: string
  /** Embebido en el panel derecho de la lista (tablet): cierra el panel en vez de navegar. */
  onVolver?: () => void
}

/** Línea de tiempo del pedido (ResVentaDetalle): cinco tramos; el actual, en blanco y a la mitad si se está preparando. El riel es el texto secundario de la barra al 25 % (sigue el tema). */
export function LineaDeTiempo({ pasos }: { pasos: NonNullable<ReturnType<typeof pasosDeLaVenta>> }) {
  const c = useColors()
  return (
    <View accessibilityRole="list" accessibilityLabel="Estado del pedido" style={{ flexDirection: 'row', gap: 4, marginHorizontal: space[4], marginBottom: space[2], padding: space[4], borderRadius: radii.tarjetaPlana, backgroundColor: c.surface }}>
      {pasos.map((p) => (
        <View key={p.etiqueta} accessibilityState={{ selected: p.actual }} style={{ flex: 1, gap: 6 }}>
          <View testID={`tramo-${p.etiqueta}`} style={{ height: 6, borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
            <View style={{ height: 6, width: p.avance === 'completo' ? '100%' : p.avance === 'medio' ? '50%' : '0%', backgroundColor: c.hechoIcon }} />
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ ...typeScale.etiqueta, ...(p.actual ? null : pesoRegular), color: p.actual ? c.text : c.textSecondary }}>{p.etiqueta}</Text>
        </View>
      ))}
    </View>
  )
}

/**
 * Detalle de la venta (láminas ResVentaDetalle, ResPresupuesto, ResRechazada y, en tablet, TabVentasDetalle y
 * TabVentasRechazada, sin salir de la lista). Qué se puede hacer sale de `accionesDeVenta` (reglas de la web).
 */
export function DetalleVenta({ id, onVolver }: Props) {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const router = useRouter()
  const { canDo } = usePermissions()
  const userId = useAuthStore((s) => s.user?.id)
  const q = useVenta(id)
  const h = q.data?.venta
  const socio = useSocio(h?.clienteId ?? '')
  const pagos = useVentaPagos(id, !!h)
  const propia = !!h && h.vendedorId === userId
  // Sin `monto`: el servidor simula el cobro de lo que falta (saldo pendiente).
  const comision = useComisionSimulacionVenta(id, propia, [h?.totalAmount, pagos.data?.montoPagado])
  const volver = { kind: 'atras' as const, onPress: onVolver ?? (() => router.back()) }
  const sec = { ...typeScale.secundario, color: c.textSecondary }

  const sinSenal = useSinSenalParaAbrir(q)
  if (sinSenal) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title="Venta" leading={volver} />
        <ErrorDeConsulta error={q.error} sinConexion titulo="No pudimos cargar la venta" onReintentar={() => { void q.refetch() }} />
      </View>
    )
  }

  if (!q.data || !h) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title="Venta" leading={volver} />
        <View style={{ padding: space[4] }}>
          {q.isError ? <Notice tone="peligro">No se pudo traer la venta. Volvé a intentar.</Notice> : <ActivityIndicator color={c.brand} />}
        </View>
      </View>
    )
  }

  const acciones = accionesDeVenta(h, canDo)
  const cliente = socio.data ?? null
  const direccion = cliente ? direccionDeEntrega(cliente) : (h.clienteNombre ?? '')
  const nombre = cliente ? nombreDelCliente(cliente) : ''
  const esPresupuesto = h.tipoOperacion === 1
  const rechazada = esEstadoVenta(h.estado, 'RechazadaAutorizacion')
  const pasos = pasosDeLaVenta(h.estado)
  const chip = chipForEstado('venta', h.estado)
  const motivos = motivosAutorizacion(h.motivoPendienteAutorizacion)
  const sim = comision.data
  const cobro = esPresupuesto ? null : cobroDeLaVenta(pagos.data)
  const entrega = esRetiroEnLocal(null, h.metodoEntregaNombre) ? etiquetaMetodo(null, h.metodoEntregaNombre, { larga: true }) : diaDeEntregaCorto(h.fechaEntrega)
  const telefono = cliente?.telefono ?? h.clienteTelefono ?? null
  const cobrar = () => router.push({ pathname: '/(tabs)/cuentas/cobro', params: { socioId: h.clienteId } } as never)
  const fecha = h.fecha ? new Date(h.fecha) : null
  const conBarra = !(rechazada || esEstadoVenta(h.estado, 'Anulada'))
  const dato = (k: string, v: string) => (
    <View style={{ flex: 1, padding: space[4], borderRadius: radii.tarjetaPlana, backgroundColor: c.surface, gap: space[1] }}>
      <Text style={sec}>{k}</Text>
      <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{v}</Text>
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title={`${tipoDeVenta(h)} ${codigoDeVenta(h)}`} subtitle={nombre ? `${direccion} · ${nombre}` : direccion} leading={volver} />
      {pasos ? <LineaDeTiempo pasos={pasos} /> : null}
      {/* Con la barra de abajo, el margen del sistema lo lleva la barra; sin ella, el contenido. */}
      <ScrollView contentContainerStyle={{ padding: space[4], paddingBottom: space[4] + (conBarra ? 0 : insetInferior), gap: space[4] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] }}>
          <Text style={sec}>{[fecha ? `${tituloDelDia(fecha)} ${horaDe(h.fecha)}` : null, h.vendedorNombre].filter(Boolean).join(' · ')}</Text>
          {chip ? <StatusChip estado={chip.estado} label={chip.label} hecho={esChipHecho(chip)} /> : null}
        </View>

        {rechazada ? (
          <>
          <VentaRechazada
            venta={h}
            deudaVencida={cliente?.deudaVencidaAmount ?? null}
            telefono={telefono}
            onCobrar={acciones.cobrar ? cobrar : null}
            onArmarIgual={canDo('MOD_VENTAS', 'create') ? () => router.push(`/(tabs)/ventas/nueva?duplicar=${h.id}` as never) : null}
            onLlamar={telefono ? () => void Linking.openURL(urlLlamar(telefono)) : null}
          />
          <AccionesDeVenta venta={q.data} acciones={acciones} onAnulada={() => (onVolver ? onVolver() : router.back())} />
          </>
        ) : (
          <>
            {esPresupuesto ? (
              <Notice tone="info">{avisoPresupuesto(esEstadoVenta(h.estado, 'Vencido'), h.fechaVencimientoPresupuesto)}</Notice>
            ) : (
              <View style={{ gap: space[2] }}>
                <Text accessibilityRole="header" style={{ ...typeScale.cuerpoDestacado, color: c.text }}>Entrega y factura</Text>
                <View style={{ flexDirection: 'row', gap: space[2] }}>{dato('Entrega', entrega ?? 'A coordinar')}{dato('Con factura', h.conFactura ? 'Sí' : 'No')}</View>
                <View style={{ flexDirection: 'row' }}>{dato('Condición de pago', textoCondicionPago(h.condicionPago))}</View>
              </View>
            )}
            {esEstadoVenta(h.estado, 'PendienteAutorizacion') ? (
              <Notice tone="advertencia" title="Quedó por autorizar porque:">
                {`${motivos.map((m) => `• ${m.charAt(0).toUpperCase()}${m.slice(1)}.`).join('\n')}${motivos.length ? '\n' : ''}Te avisamos cuando lo resuelvan.`}
              </Notice>
            ) : null}
            {h.motivoAnulacion ? <Notice tone="peligro" title="Se anuló">{h.motivoAnulacion}</Notice> : null}
            <Text accessibilityRole="header" style={{ ...typeScale.cuerpoDestacado, color: c.text }}>Productos</Text>
            <LineasDeLaVenta detalles={q.data.detalles} />
            <View style={{ gap: space[1] }}>
              {h.montoDescuentoAmount ? <TotalsRow label={`Descuento general ${mostrarNumero(h.porcentajeDescuento)} %`} importe={-h.montoDescuentoAmount} /> : null}
              {h.cargoFleteAmount ? <TotalsRow label="Flete" importe={h.cargoFleteAmount} /> : null}
              {/* IVA encima del neto: con IVA (régimen nuevo) el servidor manda el neto y el IVA por alícuota; sin IVA, un solo total como siempre. */}
              {(h.ivaAmount ?? 0) > 0 ? <TotalsRow label="Neto" importe={h.totalNetoAmount ?? 0} /> : null}
              {(h.ivaAmount ?? 0) > 0 ? (h.ivaPorAlicuota ?? []).map((f) => <TotalsRow key={f.porcentaje} label={`IVA ${f.porcentaje} %`} importe={f.iva} />) : null}
              <TotalsRow label="Total" importe={h.totalAmount} destacado />
              {sim?.comisionActiva && sim.montoCobro > 0 ? (
                <Text style={{ ...typeScale.secundario, alignSelf: 'flex-start', paddingHorizontal: space[2], borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt, color: c.text }}>
                  {`Tu comisión estimada${sim.montoCobro < h.totalAmount ? ' sobre lo pendiente de cobro' : ''} ${formatImporte(sim.montoComision)}`}
                </Text>
              ) : null}
            </View>
            {/* El Total va antes que el Cobro: primero cuánto es, después cuánto se pagó y cuánto falta. */}
            {cobro ? (
              <View style={{ gap: space[2] }}>
                <Text accessibilityRole="header" style={{ ...typeScale.cuerpoDestacado, color: c.text }}>Cobro</Text>
                <View testID="detalle-cobro" style={{ gap: space[2], padding: space[5], borderRadius: radii.tarjetaPlana, backgroundColor: c.surface }}>
                  {cobro.filas.map((f) => <TotalsRow key={f.clave} tono="tarjeta" label={f.texto} importe={f.monto} />)}
                  {cobro.saldo !== null ? <TotalsRow tono="tarjeta" destacado label="Saldo" importe={cobro.saldo} /> : null}
                </View>
              </View>
            ) : null}
            {/* Fuera de la tarjeta Cobro: un pedido pagado solo al chofer no tiene renglones de cobro todavía. */}
            <AvisoPagadoAlChofer monto={pagos.data?.pagadoAlChoferSinRendir} testID="aviso-pagado-al-chofer" />
            {h.observaciones ? <Text style={sec}>{`Observaciones: ${h.observaciones}`}</Text> : null}
            {h.motivoAutorizacion?.trim() ? (
              <View style={{ gap: space[1] }}>
                <Text accessibilityRole="header" style={{ ...typeScale.cuerpoDestacado, color: c.text }}>Motivo de la autorización</Text>
                <Text style={sec}>{h.motivoAutorizacion.trim()}</Text>
              </View>
            ) : null}
            {acciones.motivoNoEditable ? <Notice tone="info">{acciones.motivoNoEditable}</Notice> : null}
            <PressableFx accessibilityRole="link" onPress={() => router.push(`/(tabs)/socios/${h.clienteId}` as never)} android_ripple={{ color: c.surfaceAlt }} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>Ver ficha del cliente</Text>
            </PressableFx>
            <AccionesDeVenta venta={q.data} acciones={acciones} onAnulada={() => (onVolver ? onVolver() : router.back())} />
          </>
        )}
      </ScrollView>
      {!conBarra ? null : (
        <BarraDeLaVenta venta={q.data} acciones={acciones} conSaldo={(pagos.data?.saldoPendiente ?? 0) > 0} onCobrar={cobrar} />
      )}
    </View>
  )
}
