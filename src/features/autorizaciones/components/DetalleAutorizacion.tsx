import { ErrorDeConsulta } from '@/core/ui/estados'
import { useSinSenalParaAbrir } from '@/core/network/sinConexion'
import React, { useState } from 'react'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { ScrollView, Text, View } from 'react-native'
import { CircleAlert } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { Button, Notice, PieFijo, TopBar, TotalsRow, chipForEstado, formatImporte, formatPorcentaje } from '@/core/ui/fw'
import { useUltimoLeido } from '@/core/hooks/useUltimoLeido'
import { importe as cifras, radii, space, typeScale, useColors } from '@/libs/theme'
import { useAutorizacionPreview, usePendientesAutorizacion, useVenta } from '@/libs/api-client/ventas'
import { useSocio } from '@/libs/api-client/socios'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { formatRelativeTime } from '@/core/utils/fecha'
import { pideRazon, textosDeMotivos } from '../lib/motivos'
import { repartirLineas, soloMotivosDeVenta } from '../lib/conflictos'
import { LineaConProblema, numerosDeConflicto, rotuloDeConflicto } from './LineaConProblema'
import { FilaExpandible } from './FilaExpandible'
import type { LineaAjustable } from './AjusteDeCantidades'
import { estimarTotales, leerAjustes } from '../lib/ajustes'
import { ClienteParaAutorizar } from './ClienteParaAutorizar'
import { clienteDeBandeja } from './BandejaAutorizaciones'
import { DecisionSheet, type Decision } from './DecisionSheet'
import { Esqueletos } from '@/core/ui/estados/Esqueletos'

/** El servidor manda el estado como número o como nombre según el endpoint. */
const POR_AUTORIZAR = ['9', 'PendienteAutorizacion']

interface Props {
  id: string
  /** En tablet cierra el panel; en teléfono, vuelve. */
  onVolver?: () => void
}

/**
 * Detalle para autorizar (láminas AutorizarVenta y TabAutorizaciones). Los números de costo
 * y margen solo con CAP_VER_COSTOS: el servidor igual los manda en null sin el permiso. Precio,
 * mínimo y sacrificio de las líneas debajo del piso son del lado del precio: los ve quien autoriza.
 */
export function DetalleAutorizacion({ id, onVolver }: Props) {
  const c = useColors()
  const router = useRouter()
  const veCostos = useAuthStore((s) => s.hasCapability('CAP_VER_COSTOS'))
  const puedeAutorizar = useAuthStore((s) => s.hasCapability('CAP_AUTORIZAR_VENTA'))
  // Como la web (VentaGestionDetail.tsx:146-149): decidir pide la capacidad Y modificar Ventas.
  const puedeDecidir = useAuthStore((s) => s.hasCapability('CAP_AUTORIZAR_VENTA') && s.canDo('MOD_VENTAS', 'update'))
  const veCuenta = useAuthStore((s) => s.canDo('MOD_CC', 'read'))
  // Igual que el servidor (forward-system #951): la vista previa la abren Ventas:Read y
  // CAP_AUTORIZAR_VENTA. Sin CAP_VER_COSTOS llega igual, pero con el aporte en null.
  const vePreview = useAuthStore((s) => puedeAutorizar && s.canDo('MOD_VENTAS', 'read'))
  // La ficha del cliente la abre Clientes:Read en el servidor; sin ese permiso daría 403 (y quedaría logueado).
  const veClientes = useAuthStore((s) => s.canDo('MOD_CLIENTES', 'read'))
  const q = useVenta(id)
  // Quien solo autoriza deja de poder leer la venta apenas se decide (404). Con la decisión enviada o ya aceptada se sigue
  // pintando la última leída: cerrar la hoja acá dejaría en pantalla un error por una decisión que salió bien.
  const [enviando, setEnviando] = useState(false)
  const [resuelta, setResuelta] = useState(false)
  const detalle = useUltimoLeido(q.data, enviando || resuelta)
  const venta = detalle?.venta
  const porAutorizar = POR_AUTORIZAR.includes(String(venta?.estado))
  // Decidir cambia el estado de la venta y el servidor responde 400 a la vista previa de una venta que ya no espera:
  // mientras la hoja de decisión está abierta, y una vez resuelta, no se pide (la invalidación salta a las consultas apagadas).
  const [decision, setDecision] = useState<Decision | null>(null)
  const preview = useAutorizacionPreview(id, vePreview && porAutorizar && decision === null && !resuelta)
  // Saldo y condición de pago del cliente: es información de apoyo, así que ni la carga ni un error
  // (403, 404, sin red) tocan los botones. `fresco`: para decidir sobre plata no sirve un saldo de hace 5 minutos.
  const socio = useSocio(veClientes ? (venta?.clienteId ?? '') : '', { fresco: true })
  // La dirección y desde cuándo espera no vienen en el detalle de la venta: salen de su fila en la bandeja (misma consulta, en caché).
  const pendientes = usePendientesAutorizacion(puedeAutorizar && porAutorizar)
  const fila = Array.isArray(pendientes.data) ? pendientes.data.find((p) => p.id === id) : undefined
  // La versión cacheada puede tener hasta 60 s: al decidir se vuelve a pedir la venta.
  const [aviso, setAviso] = useState<string | null>(null)
  const [verSinProblema, setVerSinProblema] = useState(false)
  const [verCuenta, setVerCuenta] = useState(false)
  const [verRentabilidad, setVerRentabilidad] = useState(false)
  // Cantidades que escribe quien autoriza por línea (id del detalle); vacío = sin cambio.
  const [cantidades, setCantidades] = useState<Record<string, string>>({})
  const edicion = leerAjustes(detalle?.detalles ?? [], cantidades)
  const totales = detalle ? estimarTotales(detalle.venta, detalle.detalles, edicion) : null
  const abrirDecision = (d: Decision) => { setAviso(null); setDecision(d); void q.refetch() }
  const volver = onVolver ?? (() => router.back())
  const alResolver = () => { setResuelta(true); volver() }
  const secundario = [typeScale.secundario, { color: c.textSecondary }]
  const tarjeta = { padding: space[5], gap: space[2], borderRadius: radii.tarjetaGrande, backgroundColor: c.surface }

  const titulo = venta?.codigoPedido ?? 'Autorizar venta'
  const barra = <TopBar title={titulo} subtitle={venta ? chipForEstado('venta', venta.estado)?.label : undefined} leading={{ kind: 'atras', onPress: volver }} />

  const sinSenal = useSinSenalParaAbrir(q)
  if (!venta && sinSenal) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {barra}
        <ErrorDeConsulta error={q.error} sinConexion titulo="No se pudo cargar la venta." onReintentar={() => { void q.refetch() }} />
      </View>
    )
  }

  if (!venta) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {barra}
        <View style={{ padding: space[4] }}>
          {q.isError ? (
            <Notice tone="peligro">{mensajeDelServidor(q.error, 'No se pudo cargar la venta.')}</Notice>
          ) : (
            // Frame 23: esqueletos con la forma de las tarjetas en lugar de la ruedita.
            <Esqueletos bloques={[{ alto: 140, testID: 'esqueleto-tarjeta' }, { alto: 76 }]} />
          )}
        </View>
      </View>
    )
  }

  // Con cantidades editadas el total es una estimación (la cuenta definitiva es la del servidor al confirmar).
  // Con IVA encima del neto (venta con factura del régimen nuevo) la cuenta local es del neto: se dice "sin IVA", no se le suma IVA acá.
  const rotuloTotal = totales?.estimado ? ((venta.ivaAmount ?? 0) > 0 ? 'Total estimado sin IVA' : 'Total estimado') : 'Total'
  const totalMostrado = totales ? totales.total : venta.totalAmount
  const debajoDelMinimo = preview.data?.items ?? []
  const motivos = textosDeMotivos(venta.motivoPendienteAutorizacion, detalle?.detalleMotivos)
  const cliente = fila ? clienteDeBandeja(fila) : { titulo: venta.clienteNombre ?? '—', nombre: null }
  const desde = fila?.fechaPendiente ?? (porAutorizar ? venta.fechaModificacion : null)
  const lineaDeApoyo = [cliente.nombre, venta.vendedorNombre, desde ? formatRelativeTime(desde) : null].filter(Boolean).join(' · ')

  const detalles = detalle?.detalles ?? []
  const hayRentabilidad = veCostos || debajoDelMinimo.length > 0
  const hayCuenta = (!socio.isError && !!socio.data) || (veCuenta && !!venta.clienteId)
  const reparto = repartirLineas(detalles, detalle?.detalleMotivos)
  const soloDeVenta = reparto.sinVinculo && soloMotivosDeVenta(venta.motivoPendienteAutorizacion)
  const filtra = !reparto.sinVinculo || soloDeVenta
  const filaPlana = (d: (typeof detalles)[number], i: number) => (
    <View key={d.id} style={{ gap: space[1], paddingVertical: space[3], paddingHorizontal: space[5], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.surface2 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[2] }}>
        <View style={{ flex: 1 }}><ProductoIdentidad nombre={d.productoNombre} marca={d.marca} codigo={d.codigoPropio} estiloNombre={typeScale.secundario} /></View>
        <Text style={[typeScale.cuerpoDestacado, cifras, { color: c.text }]}>{formatImporte(totales?.subtotalDeLinea[d.id] ?? d.subtotal)}</Text>
      </View>
      <Text style={secundario}>
        {`${d.cantidad} × ${formatImporte(d.precioUnitario)}${d.porcentajeDescuentoItem > 0 ? ` · Desc. ${formatPorcentaje(d.porcentajeDescuentoItem)}` : ''}`}
      </Text>
    </View>
  )
  const tarjetaDeFilas = (lista: typeof detalles) => (
    <View testID="tarjeta-lineas" style={{ borderRadius: radii.tarjetaGrande, backgroundColor: c.surface, overflow: 'hidden' }}>
      {lista.map(filaPlana)}
    </View>
  )
  // Lo que se ajusta en la hoja: las líneas con problema (o todas si el servidor no las ató a un motivo); el resto, plegado.
  const comoAjustable = (d: (typeof detalles)[number], l?: (typeof reparto.conLio)[number]): LineaAjustable => {
    const stock = l?.conflictos.find((x) => x.tipo === 'stock')
    const unica = stock ? stock.pidio === d.cantidad : false
    return {
      id: d.id, nombre: d.productoNombre, marca: d.marca, codigo: d.codigoPropio, cantidad: d.cantidad,
      problema: l ? l.conflictos.map((x) => [rotuloDeConflicto(x), numerosDeConflicto(x)].filter(Boolean).join(' · ')).join(' / ') : null,
      tono: l ? l.severidad === 'stock' ? 'stock' : 'precio' : null,
      // Como la web: solo si falta stock pero no todo, y es la única línea del producto.
      dejarEn: stock && unica && stock.hay !== null && stock.hay > 0 && stock.hay < d.cantidad ? stock.hay : null,
    }
  }
  const ajustablesConProblema = !filtra ? detalles.map((d) => comoAjustable(d)) : soloDeVenta ? [] : reparto.conLio.map((l) => comoAjustable(l.detalle, l))
  const ajustablesSinProblema = !filtra || soloDeVenta ? [] : reparto.sinLio.map((d) => comoAjustable(d))
  const sinProblema = filtra ? (soloDeVenta ? detalles : reparto.sinLio) : []
  const expansor = filtra && sinProblema.length > 0 ? (
    <FilaExpandible
      testID="ver-sin-problema"
      rotulo={soloDeVenta ? `Ver los ${sinProblema.length} productos` : `${sinProblema.length} sin problema`}
      abierto={verSinProblema}
      onToggle={() => setVerSinProblema((v) => !v)}
      accessibilityLabel={verSinProblema ? 'Ocultar los productos sin problema' : soloDeVenta ? `Ver los ${sinProblema.length} productos` : `Ver los ${sinProblema.length} productos sin problema`}
    />
  ) : null
  const lineasDelPedido = !filtra ? (
    <>
      {/* Frame 20: las líneas como filas de una tarjeta con el subtotal a la derecha; los totales, en otra. */}
      <Text accessibilityRole="header" style={[typeScale.cuerpoDestacado, { color: c.text, marginBottom: -space[2] }]}>{`Líneas (${detalles.length})`}</Text>
      {tarjetaDeFilas(detalles)}
    </>
  ) : (
    <>
      {soloDeVenta ? (
        <View testID="sin-producto-con-problema">
          <Notice tone="info">Ningún producto tiene problema: esta venta espera por el cliente o por la comisión, no por las líneas.</Notice>
        </View>
      ) : (
        <>
          <Text accessibilityRole="header" style={[typeScale.cuerpoDestacado, { color: c.text, marginBottom: -space[2] }]}>{`Productos con problema (${reparto.conLio.length})`}</Text>
          {reparto.conLio.map((l) => (
            <LineaConProblema key={l.detalle.id} linea={l} subtotal={formatImporte(totales?.subtotalDeLinea[l.detalle.id] ?? l.detalle.subtotal)}>
              <Text style={secundario}>
                {`${l.detalle.cantidad} × ${formatImporte(l.detalle.precioUnitario)}${l.detalle.porcentajeDescuentoItem > 0 ? ` · Desc. ${formatPorcentaje(l.detalle.porcentajeDescuentoItem)}` : ''}`}
              </Text>
            </LineaConProblema>
          ))}
        </>
      )}
      {expansor}
      {verSinProblema && sinProblema.length > 0 ? tarjetaDeFilas(sinProblema) : null}
    </>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {barra}
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }} keyboardShouldPersistTaps="handled">
        {/* Lámina (Mobile, detalle): la dirección identifica al cliente y va primera; después cliente · vendedor, "N productos" y el total. */}
        <View style={tarjeta} testID="resumen-autorizacion">
          <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>{cliente.titulo}</Text>
          {lineaDeApoyo ? <Text style={secundario}>{lineaDeApoyo}</Text> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] }}>
            <Text style={secundario}>{`${detalles.length} ${detalles.length === 1 ? 'producto' : 'productos'}`}</Text>
            <Text accessibilityLabel={`${rotuloTotal}: ${formatImporte(totalMostrado)}`} style={[typeScale.cuerpoDestacado, cifras, { color: c.text }]}>{formatImporte(totalMostrado)}</Text>
          </View>
          {hayCuenta ? (
            <>
              <View style={{ height: 1, backgroundColor: c.surface2 }} />
              <FilaExpandible
                testID="ver-cuenta-cliente"
                rotulo="Cuenta del cliente"
                abierto={verCuenta}
                onToggle={() => setVerCuenta((v) => !v)}
                accessibilityLabel={verCuenta ? 'Ocultar la cuenta del cliente' : 'Ver la cuenta del cliente'}
              />
              {verCuenta ? (
                <ClienteParaAutorizar
                  embebido
                  socio={socio.isError ? null : socio.data}
                  enlace={veCuenta && venta.clienteId ? {
                    label: 'Ver cuenta corriente del cliente',
                    onPress: () => router.push({ pathname: '/(tabs)/cuentas/[id]', params: { id: venta.clienteId! } }),
                  } : undefined}
                />
              ) : null}
            </>
          ) : null}
        </View>

        {aviso ? <Notice tone="peligro">{aviso}</Notice> : null}
        {!porAutorizar ? (
          <Notice tone="info">Esta venta ya no espera autorización.</Notice>
        ) : (
          <>
            {/* Frame 19: "Por qué espera" como aviso ámbar con sus viñetas (los colores del aviso de advertencia). */}
            <View
              testID="por-que-espera"
              style={{ flexDirection: 'row', gap: space[2], padding: space[5], borderRadius: radii.tarjetaGrande, backgroundColor: c.chip.porAutorizar.bg }}
            >
              <CircleAlert size={20} color={c.chip.porAutorizar.text} strokeWidth={2} />
              <View style={{ flex: 1, gap: space[1] }}>
                <Text accessibilityRole="header" style={[typeScale.cuerpoDestacado, { color: c.chip.porAutorizar.text }]}>Por qué espera</Text>
                {motivos.map((m) => <Text key={m.clave} style={[typeScale.secundario, { color: c.chip.porAutorizar.text }]}>{`• ${m.texto}`}</Text>)}
                {venta.motivoVentaSinStock ? <Text style={[typeScale.secundario, { color: c.chip.porAutorizar.text }]}>{`Motivo del vendedor: «${venta.motivoVentaSinStock}»`}</Text> : null}
              </View>
            </View>
            {puedeDecidir ? null : (
              <Notice tone="info">
                {puedeAutorizar
                  ? 'Para autorizar o rechazar necesitás el permiso de modificar ventas. Pedíselo a un administrador.'
                  : 'Para autorizar o rechazar necesitás el permiso de autorizar ventas. Pedíselo a un administrador.'}
              </Notice>
            )}
          </>
        )}

        {/* Solo las líneas con problema (stock, margen, descuento); el resto, plegado. Totales y pedido usan TODAS. */}
        {lineasDelPedido}
        <View testID="tarjeta-totales" style={tarjeta}>
          <TotalsRow label="Subtotal" importe={totales?.subtotalBruto ?? venta.subtotalBrutoAmount} />
          {(totales?.montoDescuento ?? venta.montoDescuentoAmount) > 0 ? <TotalsRow label="Descuento general" importe={-(totales?.montoDescuento ?? venta.montoDescuentoAmount)} /> : null}
          <TotalsRow label="Flete" importe={venta.cargoFleteAmount} />
          <TotalsRow label={rotuloTotal} importe={totalMostrado} destacado />
        </View>
        {hayRentabilidad ? (
          <>
            <FilaExpandible
              testID="ver-rentabilidad"
              rotulo={veCostos ? 'Rentabilidad y margen' : 'Debajo del mínimo: detalle'}
              abierto={verRentabilidad}
              onToggle={() => setVerRentabilidad((v) => !v)}
              accessibilityLabel={verRentabilidad ? 'Ocultar la rentabilidad' : 'Ver la rentabilidad'}
            />
            {verRentabilidad ? (
              <View style={{ gap: space[4] }}>
                {veCostos ? (
                  <View style={tarjeta} testID="bloque-costos">
                    <Text style={[typeScale.cuerpoDestacado, { color: c.text }]}>Rentabilidad</Text>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={secundario}>Costo de la venta</Text>
                      <Text style={[typeScale.cuerpoDestacado, cifras, { color: c.text }]}>{formatImporte(preview.data?.costoTotal)}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={secundario}>Ganancia bruta</Text>
                      <Text style={[typeScale.cuerpoDestacado, cifras, { color: c.text }]}>{formatImporte(venta.gananciaBrutaAmount)}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={secundario}>Margen de la venta</Text>
                      <Text style={[typeScale.cuerpoDestacado, cifras, { color: c.text }]}>{formatPorcentaje(venta.margenBrutoPorcentaje)}</Text>
                    </View>
                  </View>
                ) : null}
                {debajoDelMinimo.length > 0 ? (
                  <View style={tarjeta} testID="bloque-piso">
                    <Text style={[typeScale.cuerpoDestacado, { color: c.text }]}>Debajo del mínimo</Text>
                    {/* El precio y el mínimo ya están en la tarjeta de cada producto: acá solo lo que no se repite. */}
                    {debajoDelMinimo.map((it) => (
                      <View key={it.detalleId} accessible style={{ gap: space[1], paddingTop: space[2], borderTopWidth: 1, borderTopColor: c.border }}>
                        <ProductoIdentidad nombre={it.productoNombre} marca={it.marca} codigo={it.codigoPropio} estiloNombre={typeScale.secundario} />
                        <Text style={secundario}>
                          {veCostos ? `Aporte ${formatImporte(it.aporteOverhead)} · Sacrificio ${formatImporte(it.sacrificio)}` : `Sacrificio ${formatImporte(it.sacrificio)}`}
                        </Text>
                        {veCostos ? <Text style={secundario}>{`Margen ${formatPorcentaje(it.margenPorcentaje)} · Piso ${formatPorcentaje(it.pisoPorcentaje)}`}</Text> : null}
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
      {/* Barra fija como la lámina: decidir siempre a mano, con el margen en amarillo pide motivo. */}
      {porAutorizar && puedeDecidir ? (
        <PieFijo>
          <View style={{ flexDirection: 'row', gap: space[3] }}>
          <View style={{ flex: 1 }}><Button label="Rechazar" variant="secundario" onPress={() => abrirDecision('rechazar')} /></View>
          <View style={{ flex: 1.4 }}><Button label={pideRazon(venta.motivoPendienteAutorizacion) ? 'Revisar y autorizar' : 'Autorizar'} onPress={() => abrirDecision('autorizar')} /></View>
          </View>
        </PieFijo>
      ) : null}
      <DecisionSheet
        decision={decision}
        ventaId={id}
        cliente={venta.clienteNombre ?? ''}
        version={venta.version}
        bloqueado={q.isFetching}
        razonObligatoria={pideRazon(venta.motivoPendienteAutorizacion)}
        ofrecerDescuento
        ajustes={edicion.ajustes}
        cambios={edicion.cambios}
        bloqueoDeAjustes={edicion.bloqueo}
        lineasAjustables={ajustablesConProblema}
        lineasSinProblema={ajustablesSinProblema}
        cantidades={cantidades}
        erroresDeCantidad={edicion.errores}
        onCantidad={(id, t) => setCantidades((prev) => ({ ...prev, [id]: t }))}
        onConflicto={setAviso}
        onEnviando={setEnviando}
        onClose={() => { setEnviando(false); setDecision(null) }}
        onHecho={alResolver}
      />
    </View>
  )
}
