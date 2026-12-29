import React from 'react'
import { Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { GROSOR_CONTORNO, importe, marcaDeContorno, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button } from '@/core/ui/fw'
import { marcaDeHecho } from '@/core/ui/fw/marcaDeHecho'
import type { ColumnaDelTablero } from '@/libs/api-client/logistica'
import { COLUMNAS, subtotalDeColumna, type ColumnaId, type VentaTablero } from './tablero'
import { TarjetaPedidoTablero, type OpcionesTarjeta } from './TarjetaPedidoTablero'
import { DatosDeEntregaFallida } from '@/features/logistica/porPreparar/DatosDeEntregaFallida'


/** Lo que muestra cada columna en su tarjeta, como las cuatro columnas de la web (sin sus botones). */
const OPCIONES: Record<ColumnaId, OpcionesTarjeta> = {
  aPreparar: {},
  enPreparacion: { mostrarItems: true, mostrarUltimoCambio: true },
  empacados: { mostrarHoja: true, mostrarPiezas: true, mostrarUltimoCambio: true, hecho: true },
  noEntregado: { etiquetaFecha: 'Entrega fallida', marcarAtraso: false, mostrarUltimoCambio: true },
}

/**
 * Encabezado de columna (ColumnaHeader de la web): las columnas de trabajo son lo que toca ahora (`marcaDeContorno`, sobre
 * fondo de tarjeta), Empacados es lo hecho (`marcaDeHecho` con tilde) y No entregado va en relleno de peligro (neutra si no
 * hay ninguno).
 */
export function CabeceraColumna({ id, items, total = items.length }: { id: ColumnaId; items: readonly VentaTablero[]; total?: number }) {
  const c = useColors()
  const col = COLUMNAS.find((x) => x.id === id)!
  const Icono = col.icono
  const n = total
  // "No entregado 0" no es una alarma: sin pedidos la cabecera va neutra y el color de peligro queda para cuando hay algo (MV-11).
  const neutra = id === 'noEntregado' && n === 0
  const hecha = id === 'empacados'
  const actual = id === 'aPreparar' || id === 'enPreparacion'
  const listo = marcaDeHecho(c)
  const tinta = neutra ? c.text : hecha ? listo.tinta : actual ? c.text : c.onState
  // El borde existe siempre (transparente si no toca ahora) para que las cuatro cabeceras midan lo mismo.
  const marca = marcaDeContorno(c, actual, neutra || actual ? c.surface : hecha ? listo.fondo : c.dangerFill)
  return (
    <View
      testID={`cabecera-${id}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 88, borderRadius: radii.tarjetaPlana, padding: space[5] - GROSOR_CONTORNO, ...marca }}
    >
      <View style={{ flex: 1, gap: space[1] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Icono size={24} color={tinta} strokeWidth={2.5} />
          {hecha ? <Check testID="cabecera-hecha" size={20} color={tinta} strokeWidth={3} /> : null}
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ ...typeScale.titulo, color: tinta, flexShrink: 1 }}>{col.titulo}</Text>
        </View>
        <Text style={{ ...typeScale.secundario, ...importe, color: tinta, opacity: 1 }}>{items.length < total ? `Mostrando ${items.length} de ${total}` : subtotalDeColumna(id, items)}</Text>
      </View>
      <View accessible accessibilityLabel={`${n} ${n === 1 ? 'pedido' : 'pedidos'}`}>
        <Text maxFontSizeMultiplier={1.3} style={{ ...typeScale.numeroProtagonista, ...importe, color: tinta }}>{n}</Text>
      </View>
    </View>
  )
}

/** Una columna del tablero: su encabezado, sus tarjetas y, vacía, el texto de la web. */
export function ColumnaTablero({ id, columna, hoy, onAbrir }: { id: ColumnaId; columna: ColumnaDelTablero; hoy: string; onAbrir: (v: VentaTablero) => void }) {
  const c = useColors()
  const items: readonly VentaTablero[] = columna.items
  const col = COLUMNAS.find((x) => x.id === id)!
  return (
    <View style={{ gap: space[3] }}>
      <CabeceraColumna id={id} items={items} total={columna.total} />
      {items.length === 0 ? (
        <View style={{ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana, padding: space[5] }}>
          <Text style={{ ...typeScale.secundario, color: c.textSecondary, textAlign: 'center' }}>{col.vacia}</Text>
        </View>
      ) : (
        items.map((v) => (
          <TarjetaPedidoTablero key={v.id} venta={v} hoy={hoy} opciones={OPCIONES[id]} onAbrir={() => onAbrir(v)}>
            {id === 'noEntregado' ? <DatosDeEntregaFallida pedido={v} /> : null}
          </TarjetaPedidoTablero>
        ))
      )}
      {columna.hayMas ? <Button label="Ver más" variant="secundario" loading={columna.cargandoMas} onPress={columna.verMas} /> : null}
    </View>
  )
}
