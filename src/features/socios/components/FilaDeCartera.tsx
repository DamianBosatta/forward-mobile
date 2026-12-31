import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { MoreVertical } from 'lucide-react-native'
import { StatusChip, formatImporte } from '@/core/ui/fw'
import { importe, marcaDeMenu, radii, space, typeScale, useColors } from '@/libs/theme'
import type { SaldoEnPalabras } from '../lib/saldo'
import { BotonWhatsApp } from './BotonWhatsApp'

export interface FilaDeCarteraProps {
  titulo: string
  linea2?: string | null
  /** Con quién se habla: etiqueta de WhatsApp y de los tres puntos. */
  nombre: string
  telefono?: string | null
  /** `reservado`: texto cuando no se puede ver el saldo. Null: sin renglón de saldo (nunca un 0 inventado). */
  saldo: SaldoEnPalabras | { reservado: string } | null
  /** Segundo renglón cuando una cuenta debe y la otra tiene plata a favor (`saldosEnPalabras`). */
  otroSaldo?: SaldoEnPalabras | null
  /** Solo se muestra si es mayor que 0 y el saldo es visible. */
  vencido?: number | null
  /** Nombre del vendedor; sale como "Vende: X". */
  vendedor?: string | null
  /** Chips o renglones debajo del saldo. El lector no los alcanza: decirlos en `detalleAccesible`. */
  extra?: React.ReactNode
  detalleAccesible?: string
  /** La abierta en el panel derecho de la tablet: relleno de `marcaDeMenu` y barra a la izquierda (maqueta 05b). */
  seleccionado?: boolean
  onPress: () => void
  onMenu: () => void
  onSinTelefono: () => void
  testID?: string
}

/** Ancho que ocupan WhatsApp y los tres puntos sobre el encabezado de la fila. */
const ANCHO_DE_ACCIONES = 44 * 2 + space[2]

/** Fila de la cartera de clientes y de proveedores. Presentacional: recibe los datos ya resueltos. */
export function FilaDeCartera({
  titulo, linea2, nombre, telefono, saldo, otroSaldo, vencido, vendedor, extra, detalleAccesible, seleccionado = false, onPress, onMenu, onSinTelefono, testID,
}: FilaDeCarteraProps) {
  const c = useColors()
  const reservado = saldo && 'reservado' in saldo ? saldo.reservado : null
  const visible = saldo && 'palabra' in saldo ? saldo : null
  const cifra = visible && visible.palabra !== 'Al día' ? formatImporte(visible.monto) : null
  const otraCifra = visible && otroSaldo ? formatImporte(otroSaldo.monto) : null
  const textoVencido = visible && typeof vencido === 'number' && vencido > 0 ? `Vencido ${formatImporte(vencido)}` : null
  const vende = vendedor ? `Vende: ${vendedor}` : null
  const etiqueta = [titulo, linea2, vende, reservado, visible ? [visible.palabra, cifra].filter(Boolean).join(' ') : null, otroSaldo && otraCifra ? `${otroSaldo.palabra} ${otraCifra}` : null, textoVencido, detalleAccesible]
    .filter(Boolean)
    .join(', ')
  const secundario = { ...typeScale.secundario, color: c.textSecondary }

  return (
    <View testID={testID} style={seleccionado ? marcaDeMenu(c, true) : { backgroundColor: c.surface }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityState={{ selected: seleccionado }}
        onPress={onPress}
        android_ripple={{ color: c.border }}
        style={{ padding: space[4], gap: space[2] }}
      >
        <View style={{ minHeight: 44, paddingRight: ANCHO_DE_ACCIONES, gap: 2 }}>
          <Text numberOfLines={2} style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{titulo}</Text>
          {linea2 ? <Text numberOfLines={2} style={secundario}>{linea2}</Text> : null}
          {vende ? <Text numberOfLines={1} style={secundario}>{vende}</Text> : null}
        </View>
        {reservado ? <Text style={secundario}>{reservado}</Text> : null}
        {visible ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] }}>
            <Text style={secundario}>{visible.palabra}</Text>
            {cifra ? <Text style={[typeScale.seccion, importe, { color: c.text }]}>{cifra}</Text> : null}
            {textoVencido ? (
              <View style={{ marginLeft: 'auto' }}>
                <StatusChip estado="anulado" label={textoVencido} />
              </View>
            ) : null}
          </View>
        ) : null}
        {otroSaldo && otraCifra ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] }}>
            <Text style={secundario}>{otroSaldo.palabra}</Text>
            <Text style={[typeScale.cuerpoDestacado, importe, { color: c.text }]}>{otraCifra}</Text>
          </View>
        ) : null}
        {extra}
      </Pressable>
      {/* Hermanos de la fila, no hijos: tocarlos no la abre y el lector los alcanza por separado. */}
      <View style={{ position: 'absolute', top: space[3], right: space[3], flexDirection: 'row', gap: space[2] }}>
        <BotonWhatsApp telefono={telefono} nombre={nombre} onSinTelefono={onSinTelefono} sobreGris={seleccionado} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Más acciones de ${nombre}`}
          onPress={onMenu}
          android_ripple={{ color: c.border }}
          style={{ width: 44, height: 44, borderRadius: radii.pastilla, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
        >
          <MoreVertical size={22} color={c.textSecondary} />
        </Pressable>
      </View>
      <View style={{ height: 1, backgroundColor: c.border }} />
      {seleccionado ? (
        <View testID="barra-elegida" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: space[1], backgroundColor: c.text }} />
      ) : null}
    </View>
  )
}
