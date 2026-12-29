import { iniciales } from '@/core/utils/texto'
import React from 'react'
import { Text, View, useWindowDimensions } from 'react-native'
import { GROSOR_CONTORNO, importe as cifras, marcaDeContorno, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { PressableFx } from './PressableFx'
import { StatusChip } from './StatusChip'
import { formatImporte } from './formatImporte'
import type { ChipInfo } from './estadoChip'
import { pesoSemibold } from './tipografia'

interface DocumentCardProps {
  numero: string
  vendedor: string
  /** Nombre del que salen las iniciales del avatar; por defecto, el vendedor (en compras, el proveedor). */
  avatar?: string
  /** Dirección de entrega: identifica al cliente y va como título. */
  direccion: string
  /** Nombre del cliente: línea aparte, nunca sufijo de la dirección. */
  nombre?: string | null
  hora: string
  /** Texto después de la hora, p. ej. "Entrega jue 8". */
  detalle?: string | null
  importe: number | null | undefined
  chip: ChipInfo | null
  onPress: () => void
  /**
   * Formato de las láminas de compras: sin avatar; título, una línea secundaria (el nombre, o el
   * encabezado si no hay) y el pie con el chip, la hora y el importe.
   */
  plano?: boolean
  /** The footer carries money or a reason: it wraps to as many lines as it needs and is never cut with an ellipsis. */
  pieCompleto?: boolean
  /** Solo `plano`: "Pedido 12/11/2026 10:30". Va en su propia línea, con el día y la hora argentinos. */
  fechaHora?: string | null
  /** Solo `plano`: "Último cambio 12/11/2026 15:42". Sin dato (el servidor no lo manda), no se muestra la línea. */
  ultimoCambio?: string | null
  /** Tablet: el documento abierto en el panel de al lado lleva el contorno grueso de elegido. */
  seleccionado?: boolean
}

/**
 * Desde esta escala de fuente del sistema, la cabecera (número y usuario) y el pie (hora y fecha de entrega) pasan
 * a dos líneas en vez de cortarse con puntos suspensivos (MV-08). El texto es el mismo: el número va primero, así
 * que si algo no entra lo último en perderse es el usuario.
 */
const FUENTE_GRANDE = 1.15

/**
 * Hasta este ancho (teléfono chico) la cabecera también puede usar dos líneas: el círculo de "Entregado" ocupa lugar en
 * esa fila y el nombre del vendedor no se corta.
 */
const ANCHO_ANGOSTO = 360

/** Lo ya hecho: el chip lleva el círculo verde (`StatusChip` `hecho`). En compras, "Recibido" es el mismo estado. */
export const esChipHecho = (chip: ChipInfo) => chip.estado === 'entregado'

/** Iniciales (dos letras) para el avatar: la misma regla que las del cliente (`core/utils/texto`). */
export { iniciales }

/** Tarjeta de documento FWD (lista de ventas y compras): plana: `surface` sin sombra, con contorno solo si está elegida. En compras el título es el proveedor. */
export function DocumentCard(p: DocumentCardProps) {
  const c = useColors()
  const { fontScale, width } = useWindowDimensions()
  const lineasCorte = fontScale > FUENTE_GRANDE ? 2 : 1
  const lineasCabecera = width <= ANCHO_ANGOSTO ? 2 : lineasCorte
  const encabezado = `${p.numero} · ${p.vendedor}`
  const pie = p.detalle ? `${p.hora} · ${p.detalle}` : p.hora
  const total = formatImporte(p.importe)
  const etiqueta = [encabezado, p.direccion, p.nombre, p.chip?.label, pie, total].filter(Boolean).join(', ')
  const secundario = [typeScale.secundario, { color: c.textSecondary }]
  const marca = marcaDeContorno(c, !!p.seleccionado, c.surface)
  const estadoDeSeleccion = p.seleccionado === undefined ? undefined : { selected: p.seleccionado }

  if (p.plano) {
    const fechas = [p.fechaHora ? `Pedido ${p.fechaHora}` : null, p.ultimoCambio ? `Último cambio ${p.ultimoCambio}` : null].filter(Boolean) as string[]
    const etiquetaPlana = [p.direccion, p.nombre || encabezado, p.chip?.label, p.detalle || p.hora, ...fechas, total].filter(Boolean).join(', ')
    return (
      <PressableFx
        accessibilityRole="button"
        accessibilityLabel={etiquetaPlana}
        accessibilityState={estadoDeSeleccion}
        onPress={p.onPress}
        android_ripple={{ color: c.surfaceAlt }}
        style={{ minHeight: 68, padding: space[4] - GROSOR_CONTORNO, gap: space[1], borderRadius: radii.tarjetaPlana, ...marca }}
      >
        {/* Título y importe en la misma fila: el importe no se parte ni se corre (cifras tabulares, a la derecha, ancho propio). */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[3] }}>
          <Text numberOfLines={2} style={[typeScale.cuerpoDestacado, { color: c.text, flex: 1, minWidth: 0 }]}>{p.direccion}</Text>
          <Text numberOfLines={1} testID="documento-importe" style={[typeScale.titulo, cifras, { color: c.text, flexShrink: 0, textAlign: 'right' }]}>{total}</Text>
        </View>
        <Text numberOfLines={2} style={secundario}>{p.nombre || encabezado}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space[2], paddingTop: space[1] }}>
          {p.chip && <StatusChip estado={p.chip.estado} label={p.chip.label} hecho={esChipHecho(p.chip)} />}
          <Text numberOfLines={lineasCorte} style={[secundario, { flexShrink: 1 }]}>{p.detalle || p.hora}</Text>
        </View>
        {fechas.map((f) => <Text key={f} numberOfLines={1} style={[secundario, cifras]}>{f}</Text>)}
      </PressableFx>
    )
  }

  return (
    <PressableFx
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={estadoDeSeleccion}
      onPress={p.onPress}
      android_ripple={{ color: c.surfaceAlt }}
      style={{
          flexDirection: 'row',
          gap: space[3],
          minHeight: 68,
          padding: space[4] - GROSOR_CONTORNO,
          borderRadius: radii.tarjetaPlana,
          ...marca,
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: radii.pastilla,
          backgroundColor: c.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.secundario, { ...pesoSemibold, color: c.text }]}>
          {iniciales(p.avatar ?? p.vendedor)}
        </Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: space[1] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] }}>
          <Text numberOfLines={lineasCabecera} style={[secundario, { flexShrink: 1 }]}>{encabezado}</Text>
          {p.chip && <StatusChip estado={p.chip.estado} label={p.chip.label} hecho={esChipHecho(p.chip)} />}
        </View>
        <Text numberOfLines={1} style={[typeScale.cuerpoDestacado, { color: c.text }]}>{p.direccion}</Text>
        {p.nombre ? (
          <Text numberOfLines={1} style={[typeScale.secundario, { color: c.text }]}>{p.nombre}</Text>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] }}>
          <Text numberOfLines={p.pieCompleto ? undefined : lineasCorte} style={[secundario, { flexShrink: 1 }]}>{pie}</Text>
          <Text style={[typeScale.titulo, cifras, { color: c.text, textAlign: 'right' }]}>{total}</Text>
        </View>
      </View>
    </PressableFx>
  )
}
