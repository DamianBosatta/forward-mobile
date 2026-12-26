import React, { useState } from 'react'
import { Image } from 'expo-image'
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { Package, Trash2 } from 'lucide-react-native'
import { BORDE_ELEGIDO, fondoElegido, importe, radii, space, typeScale, useColors, useSombraTarjeta } from '@/libs/theme'
import { Button, Notice, PieFijo, StatusChip, TopBar, formatImporte, pesoSemibold } from '@/core/ui/fw'
import { PROPS_TECLADO_LISTA, useRellenoTeclado } from '@/core/ui/fw/useEspacioTeclado'
import { FormContainer } from '@/core/ui/fw/FormContainer'
import { MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import type { CatalogoStockItem } from '@/libs/api-client'
import { conexionDeBooleano, type ConexionStockVivo } from '@/core/realtime/stockEnVivo'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { hasCapability } from '@/core/auth/lib/capabilities'
import { calcularSubtotalConDescuento, canViewCost, pctFromPrecio, precioFromPct } from '@/features/ventas/lib/descuentos'
import { calcularRentabilidadVenta } from '@/features/ventas/lib/rentabilidad-venta'
import { multiploDe, precioServidor, unidadesPorBultoDe, vendePorBulto, type LineaCarrito } from '../lib/carrito'
import { useAlcanzaStock } from '../hooks/useAlcanzaStock'
import { disponibleParaLinea, faltaStock, faltaStockPideAutorizacion } from '../lib/avisos'
import { MENSAJE_TOPE_SIN_CONFIGURAR, avisoPiso, avisoTope, leerNumero, mostrarNumero } from '../lib/linea'
import { MAX_DIGITOS, TOPE_CANTIDAD, errorDeCantidad, limitarDigitos } from '../lib/teclado'
import { chipsDeDescuento, presentacionDe, rotuloPresentacion, unidadesDe, valorEn, convertirModo, modoInicialDeVenta, type ModoCantidad } from '../lib/presentacion'
import { useCarritoVenta } from '../hooks/useCarritoVenta'
import { urlMiniaturaDeProducto } from '@/features/catalogo/lib/miniaturaDeProducto'

interface Props {
  /** Abierta o cerrada; al cerrarse se descarta lo tipeado. */
  visible: boolean
  /** Producto del catálogo con el stock vivo (`disponible` actualizado por el padre). Alta nueva o edición. */
  producto: CatalogoStockItem
  /** Línea que ya está en el carrito; sin ella es una alta (sin tacho de quitar). */
  linea?: LineaCarrito | null
  /** Señal de stock en vivo (`useStockVivoVenta().enVivo`); sin dato no se dibuja el indicador. */
  enVivo?: boolean
  /** Estado de la conexión (`useStockVivoVenta().conexion`): "Conectando…", "En vivo" o "Sin conexión". Manda sobre `enVivo`. */
  conexion?: ConexionStockVivo
  /** Editando una venta: las unidades que ya tenía de este producto (ya descontadas del `disponible`). */
  yaReservada?: number
  /** Lo que llevó la última vez (unidades), si la última venta lo tenía: pasó de la tarjeta del catálogo a esta pantalla. */
  llevoAntes?: number
  /** Vuelve sin cambios, o después de quitar la línea. */
  onClose: () => void
  /** "Listo, seguir cargando": la línea ya quedó en el carrito; el padre cierra la pantalla. */
  onListo?: (linea: LineaCarrito) => void
}

const ROTULO_MODO: Record<ModoCantidad, string> = { bultos: 'Bultos', unidades: 'Unidades' }

/**
 * Cantidad y oferta (lámina Oferta, S4/S6/S7): pantalla completa que une "Cantidad" y "Editar línea".
 * El carrito guarda unidades; Bultos/Unidades solo cambia cómo se ingresan (solo Bultos si el producto
 * se vende únicamente por caja). Más de lo disponible avisa pero nunca bloquea: la venta va a autorización.
 * "Listo" y el tacho escriben en `useCarritoVenta` (reemplazar / quitar), como las hojas de hoy.
 */
export function CantidadOfertaPantalla(props: Props) {
  if (!props.visible) return null
  return <Contenido key={props.producto.id} {...props} />
}

const TEXTO_CONEXION: Record<ConexionStockVivo, string> = { conectando: 'Conectando…', enVivo: 'En vivo', sinConexion: 'Sin conexión' }

function Contenido({ producto: p, linea, enVivo, conexion, yaReservada, llevoAntes, onClose, onListo }: Props) {
  const c = useColors()
  const teclado = useRellenoTeclado()
  const sombra = useSombraTarjeta()
  const user = useAuthStore((s) => s.user)
  const reemplazar = useCarritoVenta((s) => s.reemplazar)
  const quitar = useCarritoVenta((s) => s.quitar)
  const estadoConexion = conexion ?? conexionDeBooleano(enVivo)
  const base = precioServidor(p)
  const minimo = multiploDe(p)
  const pr = presentacionDe(p)
  const tope = user?.maxDescuentoPorcentaje ?? 0
  const exento = hasCapability(user?.permissions, 'CAP_EXENTO_TOPE_DESCUENTO')
  const verStock = hasCapability(user?.permissions, 'CAP_VER_CANTIDADES_STOCK')
  const venderSinStock = hasCapability(user?.permissions, 'CAP_VENDER_SIN_STOCK')
  const verCosto = canViewCost(user?.permissions)

  const unidadesIniciales = linea?.cantidad ?? minimo
  const modoInicial: ModoCantidad = modoInicialDeVenta(pr, linea?.cantidad)
  const [modo, setModo] = useState<ModoCantidad>(modoInicial)
  const [texto, setTexto] = useState(String(valorEn(pr, modoInicial, unidadesIniciales)))
  const [pctTexto, setPctTexto] = useState(mostrarNumero(linea?.descuentoPct ?? 0))
  const [precioTexto, setPrecioTexto] = useState(mostrarNumero(precioFromPct(base, linea?.descuentoPct ?? 0)))

  const valor = /^\d+$/.test(texto.trim()) ? parseInt(texto, 10) : 0
  const unidades = unidadesDe(pr, modo, valor)
  const errorCantidad = errorDeCantidad(unidades, minimo)
  const pctLeido = leerNumero(pctTexto)
  const precioLeido = leerNumero(precioTexto)
  const pctInvalido = pctLeido === null || pctLeido < 0 || pctLeido > 100
  const precioInvalido = precioLeido === null || precioLeido < 0 || precioLeido > base
  const pct = pctInvalido ? 0 : pctLeido
  const precioFinal = precioFromPct(base, pct)
  const deshabilitado = errorCantidad !== null || pctInvalido || precioInvalido
  const avisoDeTope = avisoTope(pct, tope, exento)
  const piso = avisoPiso(p, base, pct)
  // Lo que se tipea es la línea: la misma regla de falta de stock que la revisión (sin CAP_VER_CANTIDADES_STOCK decide `puedeVenderse`).
  const lineaTipeada: LineaCarrito = { productoId: p.id, producto: p, cantidad: unidades, descuentoPct: pct }
  const yaReservadas = yaReservada ? { [p.id]: yaReservada } : undefined
  const disponible = disponibleParaLinea(lineaTipeada, yaReservadas)
  const restan = disponible - unidades
  const deMas = faltaStock(lineaTipeada, verStock, yaReservadas)
  // Sin cantidades: el servidor dice si lo tipeado alcanza (sí/no). Al editar no: el `disponible` ya descuenta lo reservado.
  const { noAlcanzan } = useAlcanzaStock([{ productoId: p.id, cantidad: errorCantidad === null ? unidades : 0 }], !yaReservada)
  // Con CAP_VENDER_SIN_STOCK la falta de stock no pide autorización (misma regla que `avisosDeVenta`).
  const deMasPideAutorizar = faltaStockPideAutorizacion(lineaTipeada, { verCantidades: verStock, venderSinStock, yaReservadas })
  const noAlcanza = !deMas && !venderSinStock && noAlcanzan.has(p.id)
  const margen = verCosto
    ? calcularRentabilidadVenta({ detalles: [{ precioUnitario: precioFinal, precioCostoSnapshot: p.precioCompraBase, cantidad: unidades }], subtotalBruto: precioFinal * unidades, montoDescuento: 0 })
    : null

  const secundario = { ...typeScale.secundario, color: c.textSecondary }
  const destacado = { ...typeScale.cuerpoDestacado, color: c.text }
  const tarjeta = { padding: space[3], borderRadius: radii.tarjeta, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, ...sombra }
  const campo = { minHeight: 48, borderRadius: radii.campo, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.borderStrong, paddingHorizontal: space[3], color: c.text, ...typeScale.cuerpoDestacado, ...importe }

  const poner = (nuevoPct: number) => {
    setPctTexto(mostrarNumero(nuevoPct))
    setPrecioTexto(mostrarNumero(precioFromPct(base, nuevoPct)))
  }
  const mover = (delta: number) => setTexto(String(Math.min(TOPE_CANTIDAD, Math.max(pr.paso[modo], valor + delta * pr.paso[modo]))))
  const cambiarModo = (m: ModoCantidad) => {
    if (m === modo) return
    setModo(m)
    setTexto(String(valorEn(pr, m, convertirModo(pr, m, unidades > 0 ? unidades : minimo))))
  }
  const listo = () => {
    const nueva: LineaCarrito = { productoId: p.id, producto: p, cantidad: unidades, descuentoPct: pct }
    reemplazar(nueva)
    onListo?.(nueva)
  }
  const quitarLinea = () => {
    quitar(p.id)
    onClose()
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View testID="cantidad-oferta" accessibilityLabel="Cantidad y oferta" style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar
          title="Cantidad y oferta"
          leading={{ kind: 'atras', onPress: onClose }}
          actions={linea ? [{ icon: Trash2, accessibilityLabel: 'Quitar la línea', onPress: quitarLinea }] : []}
        />

        <View ref={teclado.ref} onLayout={teclado.onLayout} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ padding: space[4], paddingBottom: teclado.relleno + space[4] }} {...PROPS_TECLADO_LISTA}>
            <FormContainer style={{ gap: space[4] }}>
            <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'center' }}>
              <View style={{ width: 84, height: 84, borderRadius: radii.tarjeta, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.borderStrong, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {p.imageUrl ? <Image source={{ uri: urlMiniaturaDeProducto(p.imageUrl) ?? p.imageUrl }} style={{ width: 84, height: 84 }} cachePolicy="memory-disk" contentFit="cover" accessibilityIgnoresInvertColors /> : <Package size={28} color={c.textSecondary} />}
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ ...typeScale.etiqueta, color: c.textSecondary }}>{[p.marca, p.codigoPropio].filter(Boolean).join(' · ')}</Text>
                <Text style={{ ...typeScale.titulo, color: c.text }}>{p.nombre}</Text>
                <Text style={secundario}>{`${rotuloPresentacion(pr)} · lista ${formatImporte(base)}`}</Text>
                {vendePorBulto(p) ? <Text style={secundario}>{`${formatImporte(base * unidadesPorBultoDe(p))} por bulto`}</Text> : null}
                {llevoAntes ? <Text style={secundario}>{`Llevó ${mostrarNumero(llevoAntes)} la última vez`}</Text> : null}
              </View>
            </View>

            <View testID="oferta-stock" style={{ ...tarjeta, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}>
              {verStock ? (
                <>
                  <View accessible accessibilityLabel={`Disponible: ${disponible}`}>
                    <Text style={secundario}>Disponible</Text>
                    <Text style={{ ...typeScale.titulo, ...importe, color: c.text }}>{disponible}</Text>
                  </View>
                  <View accessible accessibilityLabel={`Te quedan: ${restan}`}>
                    <Text style={secundario}>Te quedan</Text>
                    <Text style={{ ...typeScale.titulo, ...importe, color: restan < 0 ? c.chip.anulado.text : c.text }}>{restan}</Text>
                  </View>
                </>
              ) : (
                <StatusChip estado={p.puedeVenderse ? 'entregado' : 'anulado'} label={p.puedeVenderse ? 'Hay stock' : 'Sin stock'} />
              )}
              {estadoConexion === undefined ? null : (
                <View testID="conexion-estado" accessible accessibilityLabel={TEXTO_CONEXION[estadoConexion].replace('…', '')} style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
                  {estadoConexion === 'conectando' ? (
                    <ActivityIndicator testID="conexion-cargando" size="small" color={c.textSecondary} />
                  ) : (
                    <View style={{ width: 8, height: 8, borderRadius: radii.pastilla, backgroundColor: estadoConexion === 'enVivo' ? c.chip.entregado.text : c.textSecondary }} />
                  )}
                  <Text style={{ ...typeScale.secundario, ...pesoSemibold, flexShrink: 1, color: estadoConexion === 'enVivo' ? c.chip.entregado.text : c.textSecondary }}>{TEXTO_CONEXION[estadoConexion]}</Text>
                </View>
              )}
            </View>
            {deMasPideAutorizar ? <Notice tone="advertencia">Pediste más de lo disponible: la venta va a autorización</Notice> : null}
            {noAlcanza ? <Notice tone="advertencia">No alcanza el stock, va a pedir autorización</Notice> : null}

            <View style={{ gap: space[2] }}>
              <Text style={secundario}>Cantidad</Text>
              <View testID="cantidad-fila" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[3] }}>
                {pr.modos.length > 1 ? (
                  <View accessibilityRole="radiogroup" accessibilityLabel="Presentación" style={{ flexDirection: 'row', padding: 3, borderRadius: radii.tarjeta, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, ...sombra }}>
                    {pr.modos.map((m) => (
                      <Pressable key={m} accessibilityRole="button" accessibilityLabel={ROTULO_MODO[m]} accessibilityState={{ selected: modo === m }} onPress={() => cambiarModo(m)}
                        style={{ minHeight: 44, paddingHorizontal: space[3] - BORDE_ELEGIDO, borderRadius: radii.campo, justifyContent: 'center', ...fondoElegido(c, modo === m) }}>
                        <Text style={{ ...typeScale.cuerpoDestacado, color: modo === m ? c.brandInk : c.textSecondary }}>{ROTULO_MODO[m]}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <Text style={destacado}>{ROTULO_MODO[pr.modos[0]]}</Text>
                )}
                <View testID="cantidad-contador" style={{ flexGrow: 1, flexBasis: 152, minWidth: 152, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, borderRadius: radii.campo, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.borderStrong }}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Uno menos" onPress={() => mover(-1)} style={{ width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ ...typeScale.titulo, color: c.text }}>−</Text>
                  </Pressable>
                  <TextInput accessibilityLabel="Cantidad" keyboardType="number-pad" value={texto} onChangeText={(t) => setTexto(limitarDigitos(t))} maxLength={MAX_DIGITOS} selectTextOnFocus
                    style={{ ...typeScale.titulo, ...importe, color: c.text, flex: 1, minWidth: 56, textAlign: 'center' }} />
                  <Pressable accessibilityRole="button" accessibilityLabel="Uno más" onPress={() => mover(1)} style={{ width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ ...typeScale.titulo, color: c.brandInk }}>+</Text>
                  </Pressable>
                </View>
              </View>
              <Text style={secundario}>{`${unidades} ${unidades === 1 ? 'unidad' : 'unidades'} en total`}</Text>
              {errorCantidad ? <MotivoDeshabilitado>{errorCantidad}</MotivoDeshabilitado> : null}
            </View>

            <View style={{ ...tarjeta, gap: space[3] }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Text style={destacado}>Oferta</Text>
                <Text style={secundario}>{exento ? 'Sin tope' : `Tu tope: ${mostrarNumero(tope)} %`}</Text>
              </View>
              <View testID="oferta-descuentos" style={{ flexDirection: 'row', gap: space[2] }}>
                {chipsDeDescuento(tope, exento).map((o) => {
                  const activo = !pctInvalido && pct === o
                  return (
                    <Pressable key={o} accessibilityRole="button" accessibilityLabel={`${o} %`} accessibilityState={{ selected: activo }} onPress={() => poner(activo ? 0 : o)}
                      style={{ flex: 1, minHeight: 44, borderRadius: radii.campo, alignItems: 'center', justifyContent: 'center', ...fondoElegido(c, activo, c.surface2), ...(activo ? null : { borderColor: c.borderStrong }) }}>
                      <Text style={{ ...typeScale.cuerpoDestacado, color: activo ? c.brandInk : c.text }}>{`${o} %`}</Text>
                    </Pressable>
                  )
                })}
              </View>
              <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: space[1] }}>
                  <Text style={secundario}>Descuento</Text>
                  <TextInput accessibilityLabel="Descuento (%)" keyboardType="decimal-pad" value={pctTexto} style={campo}
                    onChangeText={(t) => {
                      setPctTexto(t)
                      const n = leerNumero(t)
                      if (n !== null && n >= 0 && n <= 100) setPrecioTexto(mostrarNumero(precioFromPct(base, n)))
                    }} />
                  {pctInvalido ? <Text style={{ ...typeScale.secundario, color: c.chip.anulado.text }}>Ingresá un descuento entre 0 y 100.</Text> : null}
                </View>
                <View style={{ flex: 1.4, gap: space[1] }}>
                  <Text style={secundario}>Precio con descuento</Text>
                  <TextInput accessibilityLabel="Precio con descuento ($)" keyboardType="decimal-pad" value={precioTexto} style={campo}
                    onChangeText={(t) => {
                      setPrecioTexto(t)
                      const n = leerNumero(t)
                      if (n !== null && n >= 0 && n <= base) setPctTexto(mostrarNumero(pctFromPrecio(base, n)))
                    }} />
                  {precioInvalido ? <Text style={{ ...typeScale.secundario, color: c.chip.anulado.text }}>{`Ingresá un precio entre 0 y ${formatImporte(base)}.`}</Text> : null}
                </View>
              </View>
              <Text style={secundario}>Cambiás uno y el otro se recalcula solo.</Text>
              {avisoDeTope === 'porAutorizar' ? <Notice tone="advertencia">{`Tu tope de descuento es ${mostrarNumero(tope)} %. Con ${mostrarNumero(pct)} % la venta va a necesitar autorización.`}</Notice> : null}
              {avisoDeTope === 'sinConfigurar' ? <Notice tone="peligro">{MENSAJE_TOPE_SIN_CONFIGURAR}</Notice> : null}
              {piso === 'rojo' ? <Notice tone="peligro" title="Debajo del costo.">El sistema no deja guardar la venta con este precio.</Notice> : null}
              {piso === 'amarillo' ? <Notice tone="advertencia" title={`Debajo del precio mínimo (${formatImporte(p.precioMinimoRentable)}).`}>Va a quedar por autorizar.</Notice> : null}
            </View>

            {verCosto ? (
              <View testID="oferta-costos" style={{ ...tarjeta, gap: space[1] }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ ...typeScale.secundario, color: c.text }}>Precio de compra</Text>
                  <Text style={{ ...typeScale.secundario, ...importe, color: c.text }}>{formatImporte(p.precioCompraBase)}</Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ ...typeScale.secundario, color: c.text }}>Margen de la línea</Text>
                  <Text style={{ ...typeScale.secundario, ...importe, color: c.text }}>{margen ? `${mostrarNumero(margen.margenPct)} %` : '—'}</Text>
                </View>
              </View>
            ) : null}
            </FormContainer>
          </ScrollView>
        </View>

        <PieFijo>
          <FormContainer style={{ gap: space[2] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={secundario}>{`${unidades} × ${formatImporte(precioFinal)}`}</Text>
            <Text testID="oferta-subtotal" style={{ ...typeScale.titulo, ...importe, color: c.text }}>{formatImporte(calcularSubtotalConDescuento(base, unidades, pct))}</Text>
          </View>
          <Button size="lg" label="Listo, seguir cargando" disabled={deshabilitado} onPress={listo} />
          </FormContainer>
        </PieFijo>
      </View>
    </Modal>
  )
}
