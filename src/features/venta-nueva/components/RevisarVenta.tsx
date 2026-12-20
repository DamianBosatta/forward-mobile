import React, { useRef, useState, type ReactNode } from 'react'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { ArrowLeft, ChevronRight } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { BottomSheet, Button, Entrada, Notice, PieFijo, TotalsRow, formatImporte } from '@/core/ui/fw'
import { PROPS_TECLADO_LISTA, useRellenoTeclado } from '@/core/ui/fw/useEspacioTeclado'
import { FormContainer } from '@/core/ui/fw/FormContainer'
import { MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { hasCapability } from '@/features/auth/lib/capabilities'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { direccionDeEntrega, nombreDelCliente, type ClienteNombrable } from '@/features/clientes/lib/cliente'
import { useAlcanzaStock } from '../hooks/useAlcanzaStock'
import { useRevalidarStockVenta } from '../hooks/useRevalidarStockVenta'
import { precioServidor, subtotalLinea, unidadesPorBultoDe, type LineaCarrito } from '../lib/carrito'
import { disponibleParaLinea, faltaStock, totalesEstimados, type YaReservadas } from '../lib/avisos'
import { mostrarNumero } from '../lib/linea'
import type { TotalConIva } from '../lib/totalConIva'
import { FilasDeIva, totalDelPie } from './TotalConIvaVista'
import { TEXTO_VENTA_DIRECTA } from '../lib/ventaDirecta'

interface Props {
  /** Qué paso de la venta dibuja: 'carrito' (paso 3: las líneas y "Continuar a entrega") o 'entrega' (paso 4: total y confirmar). */
  paso: 'carrito' | 'entrega'
  /** Paso 3: "Continuar a entrega" lleva a la entrega y facturación (apagado sin productos). */
  onContinuar?: () => void
  /** Paso 4: vuelve al carrito, por ejemplo a corregir lo que el confirmar rechazó. */
  onVolverAlCarrito?: () => void
  cliente: ClienteNombrable | null
  descuentoGeneral: number
  flete?: number
  /** "Mañana · reparto": cuándo y cómo se entrega, si ya se sabe. */
  entrega?: string
  /** El envío en curso (deshabilita el botón). */
  enviando: boolean
  error: string | null
  /** Confirmar: el flujo existente (`useConfirmarVenta().confirmar`), que manda la venta y pide el motivo si falta stock. */
  onConfirmar: () => void | Promise<void>
  /** Algo de la venta impide guardarla (flete o cesión inválidos, presupuesto sobre el tope): el botón queda apagado. */
  deshabilitado?: boolean
  /** Por qué no se puede confirmar, si es algo que el vendedor puede corregir. */
  motivoDeshabilitado?: string
  /** Tocar una línea: abre la pantalla de cantidad y oferta. */
  onEditarLinea: (linea: LineaCarrito) => void
  /** Abre "Elegir fragancias" del producto padre (`FraganciasSheet`); sin esto la revisión no las ofrece. */
  onElegirFragancias?: (padreId: string) => void
  /** Editando una venta: lo que ya tenía por producto; el servidor ya lo descontó del `disponible`. */
  yaReservadas?: YaReservadas
  /** Texto del botón; sin esto, "Confirmar venta". Editar usa "Guardar cambios". */
  etiquetaConfirmar?: string
  /** Venta con factura: neto, IVA y total que calculó el servidor (IVA encima del neto). Sin él, la pantalla es la de siempre. */
  totalConIva?: TotalConIva
  onReintentarTotal?: () => void
  /** Por qué la venta va a quedar por autorizar (lo calcula `avisos`); sin motivos no hay aviso. */
  autorizacion?: string[]
  /** "Editar" de la sección Productos: vuelve al catálogo a sumar o sacar productos. */
  onEditarProductos?: () => void
  /** Lo que la venta nueva ajusta desde acá y no es una línea: datos de la entrega, descuento general, avisos, comisión. */
  ajustes?: ReactNode
  /** La barra superior ya dice "Revisar venta" y la dirección (mockup ventas-nueva-3): el cuerpo no las repite. */
  sinEncabezado?: boolean
  /** Venta directa (se lleva ahora): marca las líneas sin stock y pide una confirmación antes de mandar. */
  ventaDirecta?: boolean
}

/** "2 bultos × 12 = 24 u" si la cantidad es de cajas cerradas; si no, "4 u × $ 400,56". */
function detalleDe(l: LineaCarrito): string {
  const m = unidadesPorBultoDe(l.producto)
  const precio = precioServidor(l.producto)
  if (m > 1 && l.cantidad % m === 0) {
    const bultos = l.cantidad / m
    return `${mostrarNumero(bultos)} ${bultos === 1 ? 'bulto' : 'bultos'} × ${mostrarNumero(m)} = ${mostrarNumero(l.cantidad)} u`
  }
  return `${mostrarNumero(l.cantidad)} u × ${formatImporte(precio)}`
}

/**
 * Pasos 3 y 4 de la venta (lámina Carrito, S5/S6/S7). Paso 3, 'carrito': solo las líneas con el stock vuelto a chequear al abrir,
 * lo que cambió desde que se cargó marcado (el banner lo cuenta), el descuento general y "Continuar a entrega". Paso 4, 'entrega': la entrega y la
 * factura (`ajustes`), el aviso de autorización, el total y "Confirmar venta", que vuelve a chequear el stock y manda la venta
 * (no hay segunda confirmación). Si falta stock no se bloquea: el flujo de confirmar pide el motivo y la venta va a autorización.
 */
export function RevisarVenta({ paso, onContinuar, onVolverAlCarrito, cliente, descuentoGeneral, flete = 0, entrega, enviando, error, onConfirmar, deshabilitado = false, motivoDeshabilitado, onEditarLinea, onElegirFragancias, ajustes, autorizacion = [], onEditarProductos, yaReservadas, sinEncabezado = false, etiquetaConfirmar = 'Confirmar venta', totalConIva, onReintentarTotal, ventaDirecta = false }: Props) {
  const c = useColors()
  const teclado = useRellenoTeclado()
  const verCantidades = hasCapability(useAuthStore((s) => s.user?.permissions), 'CAP_VER_CANTIDADES_STOCK')
  const venderSinStock = hasCapability(useAuthStore((s) => s.user?.permissions), 'CAP_VENDER_SIN_STOCK')
  const { lineas, cambios, confirmado, sinConexion, revalidando, revalidar } = useRevalidarStockVenta()
  // Sin cantidades: el servidor dice, por producto, si lo pedido alcanza (sí/no, nunca el número). Al editar no se
  // consulta: el `disponible` ya descuenta lo que esta venta reservó y daría un falso "no alcanza".
  const alcanza = useAlcanzaStock(lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad })), !yaReservadas)
  const [confirmando, setConfirmando] = useState(false)
  const [pideConfirmarDirecta, setPideConfirmarDirecta] = useState(false)
  // El estado no alcanza como guardia: dos toques antes del re-render leen el mismo `confirmando`.
  const enCurso = useRef(false)
  const t = totalesEstimados(lineas, descuentoGeneral, flete)
  const lista = lineas.reduce((a, l) => a + l.producto.precioVenta * l.cantidad, 0)
  const ofertas = lista - t.subtotal
  // Los productos con sus descuentos, sin el flete: lo que cierra el carrito antes de la entrega.
  const productos = totalesEstimados(lineas, descuentoGeneral).total
  const secundario = { ...typeScale.secundario, color: c.textSecondary }
  const pie = totalDelPie(totalConIva, t.total)
  const conDesglose = totalConIva?.estado === 'listo' && !!totalConIva.desglose

  const confirmar = async () => {
    // El stock se vuelve a chequear justo antes: confirmar decide con lo que haya en ese momento.
    // Sin señal `revalidar` vuelve enseguida (no espera a la red) y la venta sigue a la cola sin señal.
    if (enCurso.current) return
    enCurso.current = true
    setConfirmando(true)
    try {
      try {
        await revalidar()
      } finally {
        setConfirmando(false)
      }
      await onConfirmar()
    } finally {
      enCurso.current = false
    }
  }

  function estadoDeStock(l: LineaCarrito, cambio: boolean): { texto: string; alerta: boolean } {
    if (ventaDirecta && faltaStock(l, verCantidades, yaReservadas)) return { alerta: true, texto: 'Sin stock en este depósito: no se puede vender directo' }
    if (sinConexion) return { texto: 'Sin conexión: el stock se revisa al enviar', alerta: false }
    if (!confirmado) return { texto: revalidando ? 'Revisando el stock…' : 'No se pudo confirmar el stock', alerta: !revalidando }
    if (venderSinStock && faltaStock(l, verCantidades, yaReservadas)) return { alerta: false, texto: 'Sin stock: lo podés vender igual' }
    if (faltaStock(l, verCantidades, yaReservadas)) {
      return { alerta: true, texto: verCantidades ? `Quedan ${mostrarNumero(Math.max(disponibleParaLinea(l, yaReservadas), 0))}, pediste ${mostrarNumero(l.cantidad)}: tocá para ajustar` : 'Sin stock ahora: tocá para ajustar' }
    }
    if (cambio) return { alerta: false, texto: verCantidades ? `Stock actualizado: quedan ${mostrarNumero(disponibleParaLinea(l, yaReservadas))}` : 'Hay stock ahora' }
    if (!venderSinStock && alcanza.noAlcanzan.has(l.productoId)) return { alerta: true, texto: 'No alcanza el stock, va a pedir autorización' }
    if (alcanza.revisando) return { alerta: false, texto: 'Revisando el stock…' }
    return { alerta: false, texto: 'Stock confirmado ahora' }
  }

  return (
    <View style={{ flex: 1 }}>
      <View ref={teclado.ref} onLayout={teclado.onLayout} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space[4], paddingBottom: teclado.relleno + space[4] }} {...PROPS_TECLADO_LISTA}>
          <FormContainer style={{ gap: space[3] }}>
          {sinEncabezado || paso !== 'carrito' ? null : <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>Revisar venta</Text>}
          {cliente && !sinEncabezado && paso === 'carrito' ? (
            <View style={{ gap: 2 }}>
              <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{direccionDeEntrega(cliente)}</Text>
              {nombreDelCliente(cliente) ? <Text style={secundario}>{nombreDelCliente(cliente)}</Text> : null}
            </View>
          ) : null}
          {cambios.length > 0 ? (
            <Notice tone="advertencia" testID="revisar-banner-stock">
              {`El stock cambió mientras cargabas: revisá ${cambios.length} ${cambios.length === 1 ? 'producto' : 'productos'}.`}
            </Notice>
          ) : null}
          {paso === 'entrega' && onVolverAlCarrito && !error ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Volver al carrito" onPress={onVolverAlCarrito} android_ripple={{ color: c.border }}
              style={{ minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <ArrowLeft size={16} color={c.textSecondary} />
              <Text style={{ ...typeScale.cuerpoDestacado, color: c.textSecondary }}>Volver al carrito</Text>
            </Pressable>
          ) : null}
          {paso === 'carrito' && error ? <Notice tone="peligro" testID="carrito-error">{error}</Notice> : null}
          {paso === 'entrega' && autorizacion.length > 0 ? (
            <Notice tone="advertencia" title={ventaDirecta ? 'Esta venta no se puede llevar ahora' : 'Esta venta necesita autorización'} testID="revisar-autorizacion">
              {`${autorizacion.map((m) => `• ${m.charAt(0).toUpperCase()}${m.slice(1)}.`).join('\n')}\n${ventaDirecta ? TEXTO_VENTA_DIRECTA.noPasaPorAutorizacion : 'Podés confirmarla igual: queda en Por autorizar.'}`}
            </Notice>
          ) : null}
          {paso === 'carrito' ? (
          <View style={{ borderRadius: radii.tarjetaGrande, backgroundColor: c.surface, paddingHorizontal: space[5], paddingBottom: space[2] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>Productos</Text>
            {onEditarProductos ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Editar productos" onPress={onEditarProductos} android_ripple={{ color: c.surfaceAlt }} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>Editar</Text>
              </Pressable>
            ) : null}
          </View>
          {lineas.map((l, i) => {
            const padreId = l.producto.productoPadreId
            // Una sola vez por producto padre: sus variantes se reparten juntas en `FraganciasSheet`.
            const ofreceFragancias = !!onElegirFragancias && !!padreId && lineas.findIndex((x) => x.producto.productoPadreId === padreId) === i
            const cambio = cambios.some((x) => x.productoId === l.productoId)
            const { texto, alerta } = estadoDeStock(l, cambio)
            const color = alerta ? c.chip.porAutorizar.text : c.chip.entregado.text
            return (
              <Entrada key={l.productoId} tipo="fila" indice={i}>
              <View
                testID={cambio ? `linea-cambio-${l.productoId}` : undefined}
                style={{ paddingVertical: space[3], paddingHorizontal: space[2], borderRadius: radii.campo, gap: space[1], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.border, ...(cambio ? { borderWidth: 2, borderColor: c.chip.porAutorizar.text } : null) }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint="Ajustar cantidad y oferta"
                  onPress={() => onEditarLinea(l)}
                  style={{ gap: space[1] }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[2] }}>
                    <View style={{ flex: 1 }}>
                      <ProductoIdentidad nombre={l.producto.nombre} marca={l.producto.marca} codigo={l.producto.codigoPropio} lineasNombre={3} />
                    </View>
                    <Text style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{formatImporte(subtotalLinea(l))}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                    <Text style={{ ...secundario, ...importe }}>{detalleDe(l)}</Text>
                    {l.descuentoPct > 0 ? (
                      <View style={{ paddingHorizontal: space[3], borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt }}>
                        <Text style={{ ...typeScale.secundario, color: c.text }}>{`−${mostrarNumero(l.descuentoPct)} %`}</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
                    <Text style={{ ...typeScale.secundario, color }}>{texto}</Text>
                  </View>
                </Pressable>
                {ofreceFragancias ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Elegir fragancias de ${l.producto.nombre.split(' - ')[0]}`} onPress={() => onElegirFragancias?.(padreId!)}
                    style={{ minHeight: 44, justifyContent: 'center' }}>
                    <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>Elegir fragancias</Text>
                  </Pressable>
                ) : null}
              </View>
              </Entrada>
            )
          })}
          </View>
          ) : null}
          {ajustes}
          <Entrada tipo="tarjeta" style={{ gap: space[2], paddingTop: space[2] }}>
            {paso === 'carrito' ? (
              <>
                <TotalsRow label="Subtotal de lista" importe={lista} />
                {ofertas > 0 ? <TotalsRow label="Descuentos de línea" importe={-ofertas} /> : null}
                {t.descuento > 0 ? <TotalsRow label="Descuento general" importe={-t.descuento} /> : null}
              </>
            ) : (
              <>
                {/* Con IVA y sin flete "Total de productos" y "Neto" son el mismo número: solo se muestra "Neto". */}
                {conDesglose && flete <= 0 ? null : <TotalsRow label="Total de productos" importe={productos} />}
                {flete > 0 ? <TotalsRow label="Flete (logística propia)" importe={flete} /> : null}
                <FilasDeIva total={totalConIva} onReintentar={onReintentarTotal} />
              </>
            )}
            {entrega ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[2] }}>
                <Text style={secundario}>Entrega</Text>
                <Text style={secundario}>{entrega}</Text>
              </View>
            ) : null}
            <Text style={secundario}>Los totales son estimados: el total final lo calcula el sistema al guardar.</Text>
          </Entrada>
          </FormContainer>
        </ScrollView>
      </View>
      {paso === 'carrito' ? (
        <PieFijo fondo="bg">
          <FormContainer style={{ gap: space[2] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={secundario}>Total de productos</Text>
            <Text testID="carrito-paso-total" style={{ ...typeScale.titulo, ...importe, color: c.text }}>{formatImporte(productos)}</Text>
          </View>
          <Button size="lg" label="Continuar a entrega" iconoFinal={ChevronRight} onPress={() => onContinuar?.()} disabled={lineas.length === 0} />
          {lineas.length === 0 ? <MotivoDeshabilitado>Agregá al menos un producto para seguir.</MotivoDeshabilitado> : null}
          </FormContainer>
        </PieFijo>
      ) : (
        <PieFijo fondo="bg">
          <FormContainer style={{ gap: space[2] }}>
          {error ? (
            <>
              <Notice tone="peligro">{error}</Notice>
              {onVolverAlCarrito ? <Button label="Volver al carrito" variant="secundario" onPress={onVolverAlCarrito} /> : null}
            </>
          ) : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={secundario}>{pie.rotulo}</Text>
            <Text testID="revisar-total" style={{ ...typeScale.titulo, ...importe, color: c.text }}>{pie.texto}</Text>
          </View>
          <Button size="lg" label={etiquetaConfirmar} onPress={() => { if (ventaDirecta) setPideConfirmarDirecta(true); else void confirmar() }} loading={enviando || confirmando} disabled={enviando || confirmando || deshabilitado || lineas.length === 0} />
          {motivoDeshabilitado ? <MotivoDeshabilitado>{motivoDeshabilitado}</MotivoDeshabilitado> : null}
          </FormContainer>
          <BottomSheet visible={pideConfirmarDirecta} onClose={() => setPideConfirmarDirecta(false)} accessibilityLabel={TEXTO_VENTA_DIRECTA.confirmarTitulo}>
            <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>{TEXTO_VENTA_DIRECTA.confirmarTitulo}</Text>
            <Text style={{ ...typeScale.cuerpo, color: c.text }}>{TEXTO_VENTA_DIRECTA.confirmarTexto}</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={secundario}>Total</Text>
              <Text style={{ ...typeScale.titulo, ...importe, color: c.text }}>{pie.texto}</Text>
            </View>
            <Button label="Confirmar" onPress={() => { setPideConfirmarDirecta(false); void confirmar() }} />
            <Button label="Cancelar" variant="secundario" onPress={() => setPideConfirmarDirecta(false)} />
          </BottomSheet>
        </PieFijo>
      )}
    </View>
  )
}
