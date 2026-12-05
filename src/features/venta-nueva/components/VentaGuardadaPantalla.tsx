import { irA } from '@/core/navigation/irA'
import React from 'react'
import { esRetiroEnLocal, etiquetaMetodo } from '@/core/utils/metodoEntrega'
import { PressableFx } from '@/core/ui/fw/PressableFx'
import { ActivityIndicator, Linking, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Check } from 'lucide-react-native'
import { FONT, importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, Notice, TopBar, chipForEstado, formatImporte } from '@/core/ui/fw'
import { usePuedeCobrar } from '@/features/cuentas/lib/permiso'
import { urlWhatsApp } from '@/features/clientes/lib/contacto'
import { direccionDeEntrega, nombreDelCliente } from '@/features/clientes/lib/cliente'
import { useVenta } from '@/libs/api-client/ventas'
import { useSocio } from '@/libs/api-client/socios'
import { esEstadoVenta } from '@/core/constants/estados'
import { diaDeEntregaCorto } from '@/features/ventas/lib/entrega'
import { codigoDeVenta, resumenDeLineas, rotuloCliente, tipoDeVenta } from '../lib/ventaGuardada'
import { AccionesVenta } from './AccionesVenta'

interface Props {
  id: string
  /** Lo que dijo el servidor al guardar (useConfirmarVenta): "quedó por autorizar porque…". */
  mensaje?: string
}

/**
 * V8 listo (CalleListo / TabCalleListo, sobre la lámina Guardada del plan 9): que se envió, para quién y cuándo se
 * entrega, el resumen, lo que dijo el servidor y qué hacer ahora (WhatsApp, PDF, cobrar, otra venta, Mi día).
 */
export function VentaGuardadaPantalla({ id, mensaje }: Props) {
  const c = useColors()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const puedeCobrarPagos = usePuedeCobrar()
  // Recién guardada: el caché trae la versión de antes del guardado; las acciones (convertir, anular, editar) usan la vigente.
  const q = useVenta(id, { fresco: true })
  const socio = useSocio(q.data?.venta.clienteId ?? '')
  const listo = () => irA(router, '/(tabs)/ventas', 'replace')
  const vigente = q.isFetchedAfterMount && q.isSuccess ? q.data : undefined
  const h = vigente?.venta
  const tipo = h ? tipoDeVenta(h) : 'Venta'
  const secundario = { ...typeScale.secundario, color: c.textSecondary }
  const negrita = { fontFamily: FONT.semibold, fontWeight: '600' as const }

  if (!vigente || !h) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title="Venta guardada" />
        <View style={{ padding: space[4], gap: space[3] }}>
          {q.isError ? <Notice tone="peligro">No se pudo traer la venta. Ya quedó guardada: la ves en la lista.</Notice> : <ActivityIndicator color={c.brand} />}
          {q.isError ? <Button label="Listo" onPress={listo} /> : null}
        </View>
      </View>
    )
  }
  const rotulo = socio.data ? rotuloCliente(socio.data) : (h.clienteNombre ?? '')
  const porAutorizar = esEstadoVenta(h.estado, 'PendienteAutorizacion')
  const esPedido = tipo === 'Pedido'
  const confirmada = esEstadoVenta(h.estado, 'Confirmada')
  const entrega = esRetiroEnLocal(null, h.metodoEntregaNombre) ? etiquetaMetodo(null, h.metodoEntregaNombre, { larga: true }) : diaDeEntregaCorto(h.fechaEntrega)
  const chip = chipForEstado('venta', h.estado)
  const whatsapp = urlWhatsApp(socio.data?.telefono)
  // Cobrar: la misma regla que la ficha del cliente (cobros del módulo Pagos y cuenta del cliente a la vista); una venta por autorizar todavía no se cobra (S5).
  const puedeCobrar = esPedido && !porAutorizar && socio.data?.puedeVerCuentaCorriente === true && puedeCobrarPagos
  const mandarPorWhatsApp = () => {
    if (!whatsapp) return
    const texto = `Hola, te paso el ${tipo.toLowerCase()} ${codigoDeVenta(h)} por ${formatImporte(h.totalAmount)}.`
    void Linking.openURL(`${whatsapp}?text=${encodeURIComponent(texto)}`)
  }

  const direccion = socio.data ? direccionDeEntrega(socio.data) : (h.clienteNombre ?? '')
  const nombre = socio.data ? nombreDelCliente(socio.data) : ''
  const fila = (k: string, v: React.ReactNode, ultima = false) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: space[12], borderBottomWidth: ultima ? 0 : 2, borderBottomColor: c.ink }}>
      <Text style={{ ...secundario, color: c.ink }}>{k}</Text>
      {v}
    </View>
  )

  return (
    <View testID="venta-guardada" style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title="Venta guardada" />
      <ScrollView contentContainerStyle={{ padding: space[4], paddingBottom: insets.bottom + space[6], gap: space[4] }}>
        <View testID="venta-guardada-resumen" style={{ padding: space[5], borderRadius: radii.tarjetaGrande, backgroundColor: c.lime, gap: space[2] }}>
          <View style={{ gap: space[1], paddingBottom: space[2] }}>
            <View testID="venta-guardada-marca" style={{ width: 56, height: 56, borderRadius: radii.pastilla, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Check size={30} color={c.lime} strokeWidth={2.5} />
            </View>
            <Text accessibilityRole="header" style={{ ...typeScale.titulo, ...negrita, color: c.ink, marginTop: space[2] }}>
              {`${tipo === 'Pedido' ? 'Venta' : tipo} ${codigoDeVenta(h)} ${esPedido && confirmada ? 'confirmada' : esPedido ? 'guardada' : 'guardado'}`}
            </Text>
            <Text style={{ ...typeScale.cuerpoDestacado, color: c.ink }}>{direccion}</Text>
            {nombre ? <Text style={{ ...secundario, color: c.ink }}>{nombre}</Text> : null}
            <Text style={{ ...secundario, color: c.ink }}>{resumenDeLineas(vigente.detalles)}</Text>
          </View>
          {fila('Estado', chip ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 32, paddingHorizontal: space[3], borderRadius: radii.pastilla, backgroundColor: c.ink }}>
              <View style={{ width: 10, height: 10, borderRadius: radii.pastilla, backgroundColor: c.chipFill[chip.estado].bg }} />
              <Text style={{ ...typeScale.etiquetaChip, color: c.lime }}>{chip.label}</Text>
            </View>
          ) : <Text style={{ ...typeScale.cuerpo, color: c.ink }}>{rotulo}</Text>)}
          {entrega ? fila('Entrega', <Text style={{ ...typeScale.cuerpoDestacado, color: c.ink }}>{entrega}</Text>) : null}
          {fila('Total', <Text style={{ ...typeScale.titulo, ...importe, ...negrita, color: c.ink }}>{formatImporte(h.totalAmount)}</Text>, true)}
        </View>
        <Notice tone={porAutorizar ? 'advertencia' : 'exito'}>
          {mensaje ?? (porAutorizar ? 'Falta que la autoricen. Hasta entonces no sale a reparto. Te avisamos cuando la resuelvan.' : 'Quedó guardado.')}
        </Notice>
        {!porAutorizar ? <Text style={secundario}>La factura no se hace desde el teléfono: la emite la oficina.</Text> : null}
        <Button label="Ver la venta" onPress={() => irA(router, { pathname: '/(tabs)/ventas/[id]', params: { id } })} />
        {puedeCobrar ? <Button label="Cobrar ahora" variant="secundario" onPress={() => irA(router, { pathname: '/(tabs)/cuentas/cobro', params: { socioId: h.clienteId } })} /> : null}
        {whatsapp ? <Button label={porAutorizar ? 'Avisar al cliente por WhatsApp' : 'Mandar por WhatsApp'} variant="secundario" onPress={mandarPorWhatsApp} /> : null}
        <AccionesVenta venta={vigente} rotulo={rotulo} />
        <Button label="Vender a otro cliente" variant="secundario" onPress={() => irA(router, '/(tabs)/ventas/nueva', 'replace')} />
        <PressableFx accessibilityRole="button" accessibilityLabel="Volver a Mi día" onPress={() => irA(router, '/(tabs)', 'replace')} android_ripple={{ color: c.surfaceAlt }} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>Volver a Mi día</Text>
        </PressableFx>
        <PressableFx accessibilityRole="button" accessibilityLabel="Listo" onPress={listo} android_ripple={{ color: c.surfaceAlt }} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>Listo</Text>
        </PressableFx>
      </ScrollView>
    </View>
  )
}
