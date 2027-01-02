import React, { useState } from 'react'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { ActivityIndicator, Text, View } from 'react-native'
import { PackageCheck, PackageX } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, Field, Notice, OptionCard, Stepper, TildeDeExito } from '@/core/ui/fw'
import { MENSAJE_SIN_CONEXION } from '@/core/api/errores'
import type { LineaParada } from '@/libs/api-client/logistica'
import { ElegirChip } from '@/features/cuentas/components/ElegirChip'
import { leerNumero } from '@/core/utils/numero'
import { RENGLONES_PARA_BUSCAR } from '@/core/utils/texto'
import { MOTIVOS_DEVOLUCION, filasDeDevolucion } from './entrega'

/** Lámina chofer-03-devoluciones: "¿Tiene devoluciones?", Sí o No y nada más. Tocar una opción avanza; la elegida se ve al volver. */
export function EleccionDevolucion({ valor, onElegir }: { valor: boolean | null; onElegir: (hay: boolean) => void }) {
  const c = useColors()
  return (
    <View accessibilityLabel="¿Hay devolución?" style={{ gap: space[3] }}>
      <Text accessibilityRole="header" style={{ ...typeScale.tituloGrande, color: c.text }}>¿Tiene devoluciones?</Text>
      <OptionCard minHeight={132} icon={PackageCheck} label="No" selected={valor === false} onPress={() => onElegir(false)} />
      <OptionCard minHeight={132} icon={PackageX} label="Sí" selected={valor === true} onPress={() => onElegir(true)} />
    </View>
  )
}

const marcaDe = (r: LineaParada) => r.marca ?? ''

/** Lámina "Devolución enviada" (S19): lo marcado queda para que el depósito la autorice; el chofer sigue con el cobro. */
export function DevolucionEnviada({ onSeguir }: { onSeguir: () => void }) {
  const c = useColors()
  return (
    <View accessibilityLabel="Devolución enviada" style={{ gap: space[3], alignItems: 'center', paddingTop: space[6] }}>
      <TildeDeExito />
      <Text accessibilityRole="header" style={{ ...typeScale.tituloGrande, color: c.text, textAlign: 'center' }}>Devolución enviada</Text>
      <Text style={{ ...typeScale.cuerpo, color: c.textSecondary, textAlign: 'center' }}>Depósito la va a autorizar cuando reciba la mercadería. Seguí con el cobro.</Text>
      <View style={{ alignSelf: 'stretch' }}>
        <Button size="xl" variant="primario" label="Seguir con el cobro" onPress={onSeguir} />
      </View>
    </View>
  )
}

interface Props {
  renglones: LineaParada[] | undefined
  cargando: boolean
  conError: boolean
  /** Los renglones no llegaron a pedirse: no hay red y no están guardados. */
  sinSenal?: boolean
  /** Cantidad devuelta por renglón (`ventaDetalleId` → texto del campo). */
  valores: Record<string, string>
  onCambio: (ventaDetalleId: string, valor: string) => void
  /** Cantidad devuelta por línea con fragancias (`productoPadreId` → texto del campo): una sola cantidad por línea. */
  valoresPorLinea?: Record<string, string>
  onCambioPorLinea?: (productoPadreId: string, valor: string) => void
  /** TODO API: el motivo no tiene campo por devolución; viaja en las observaciones de la entrega. */
  motivo: string | null
  onMotivo: (motivo: string) => void
}

/** Lo que el cliente devuelve en el momento (chofer-03--productos). Queda Solicitada: el depósito la autoriza después. */
export function DevolucionEnEntrega({ renglones, cargando, conError, sinSenal, valores, onCambio, valoresPorLinea = {}, onCambioPorLinea, motivo, onMotivo }: Props) {
  const c = useColors()
  const [busqueda, setBusqueda] = useState('')
  const disponibles = filasDeDevolucion(renglones)
  // Con pocas filas se ve todo de un vistazo; desde 8 se busca por nombre o marca (S12).
  const conBuscador = disponibles.length >= RENGLONES_PARA_BUSCAR
  const buscado = busqueda.trim().toLowerCase()
  const textoDe = (f: (typeof disponibles)[number]) => (f.tipo === 'linea' ? `${f.lineaNombre} ${f.marca ?? ''}` : `${f.renglon.productoNombre ?? ''} ${marcaDe(f.renglon)}`).toLowerCase()
  const visibles = conBuscador && buscado ? disponibles.filter((f) => textoDe(f).includes(buscado)) : disponibles
  const cantidadDe = (id: string) => Math.max(0, leerNumero(valores[id] ?? '') ?? 0)
  const cantidadDeLinea = (id: string) => Math.max(0, leerNumero(valoresPorLinea[id] ?? '') ?? 0)
  const cargadas = disponibles
    .map((f) => (f.tipo === 'linea' ? cantidadDeLinea(f.productoPadreId) : cantidadDe(f.renglon.ventaDetalleId ?? '')))
    .filter((n) => n > 0)
  const unidades = cargadas.reduce((t, n) => t + n, 0)
  const hayLineas = visibles.some((f) => f.tipo === 'linea')
  return (
    <View accessibilityLabel="Devolución" style={{ gap: space[4] }}>
      <Text accessibilityRole="header" style={{ ...typeScale.tituloGrande, color: c.text }}>¿Qué devuelve?</Text>
      {cargando ? <ActivityIndicator color={c.brand} accessibilityLabel="Cargando los productos del pedido" /> : null}
      {conError ? <Notice tone="peligro">No se pudieron cargar los productos del pedido.</Notice> : null}
      {sinSenal ? <Notice tone="peligro">{MENSAJE_SIN_CONEXION}</Notice> : null}
      {conBuscador ? <Field limpiable label="Buscar producto o marca" value={busqueda} onChangeText={setBusqueda} autoCorrect={false} /> : null}
      {hayLineas ? (
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
          En las líneas con fragancias contá las unidades de la línea, sin separar por fragancia: la oficina las reparte.
        </Text>
      ) : null}
      {visibles.map((fila) => {
        const esLinea = fila.tipo === 'linea'
        const r = fila.tipo === 'renglon' ? fila.renglon : null
        const id = esLinea ? fila.productoPadreId : (r?.ventaDetalleId ?? '')
        const nombre = esLinea ? fila.lineaNombre : (r?.productoNombre ?? 'Producto')
        const tope = esLinea ? fila.disponible : (r?.cantidadDisponible ?? 0)
        const pidio = esLinea ? fila.vendida : (r?.cantidadVendida ?? r?.cantidadDisponible)
        return (
          <View key={id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4], borderRadius: radii.fila, backgroundColor: c.surface }}>
            <View style={{ flex: 1 }}>
              <ProductoIdentidad nombre={nombre} marca={esLinea ? fila.marca : r?.marca} codigo={esLinea ? fila.codigoPropio : r?.codigoPropio} />
              <Text style={{ ...typeScale.secundario, ...importe, color: c.textSecondary }}>{`${esLinea ? 'Línea con fragancias · ' : ''}Pidió ${pidio} · hasta ${tope}`}</Text>
            </View>
            <Stepper
              nombre={nombre}
              max={tope}
              value={esLinea ? cantidadDeLinea(id) : cantidadDe(id)}
              onChange={(n) => (esLinea ? onCambioPorLinea?.(id, n > 0 ? String(n) : '') : onCambio(id, n > 0 ? String(n) : ''))}
            />
          </View>
        )
      })}
      <ElegirChip
        titulo="Motivo"
        opciones={MOTIVOS_DEVOLUCION.map((m) => ({ id: m, label: m }))}
        valor={motivo}
        onCambio={onMotivo}
      />
      <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
        La nota de crédito queda pendiente hasta que el depósito reciba la mercadería. La deuda del cliente no cambia todavía.
      </Text>
      {unidades > 0 ? (
        <Text accessibilityLiveRegion="polite" style={{ ...typeScale.cuerpoDestacado, color: c.text }}>
          {`Devuelve ${unidades} ${unidades === 1 ? 'unidad' : 'unidades'} en ${cargadas.length} ${cargadas.length === 1 ? 'producto' : 'productos'}`}
        </Text>
      ) : null}
    </View>
  )
}
