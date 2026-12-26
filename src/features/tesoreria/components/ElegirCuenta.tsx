import React, { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Landmark } from 'lucide-react-native'
import { BORDE_ELEGIDO, fondoElegido, importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Notice, formatImporte } from '@/core/ui/fw'
import { pesoSemibold } from '@/core/ui/fw/tipografia'
import type { CuentaCorrienteResumenDto } from '@/libs/api-client/types'
import { MarcaRadio } from '@/features/venta-nueva/components/MarcaRadio'

/** Lo que el selector necesita de una cuenta: el saldo es opcional (la lista liviana no lo trae). */
type CuentaElegible = Pick<CuentaCorrienteResumenDto, 'id' | 'nombre'> & { saldoActual?: number | null }

interface Props {
  titulo: string
  cuentas: CuentaElegible[]
  valor: string | null
  onCambio: (id: string) => void
  /** Opción extra al final (p. ej. "Ninguna: la plata sale"), con su valor. */
  extra?: { valor: string; label: string }
  /** Dentro de la tarjeta conectada Desde → Hacia: las opciones sin elegir van sin marco propio. */
  plano?: boolean
  /** Mientras las cuentas se cargan no se avisa que faltan. */
  cargando?: boolean
}

/**
 * Lista de cuentas propias para elegir una, con el saldo que informa el servidor cuando lo manda (lámina Transferencia).
 * Cada cuenta es una fila con radio (propuesta "Finanzas como venta", frames 10 y 14): la elegida lleva borde y marca, no solo color.
 */
export function ElegirCuenta({ titulo, cuentas, valor, onCambio, extra, plano = false, cargando = false }: Props) {
  const c = useColors()
  // Elegida la cuenta, la tarjeta se pliega a una sola fila (lámina Transferencia); "Cambiar" vuelve a abrir la lista.
  const [abierta, setAbierta] = useState(false)
  const opciones = [
    ...cuentas.map(k => ({ id: k.id, label: k.nombre, saldo: k.saldoActual == null ? '' : formatImporte(k.saldoActual) })),
    ...(extra ? [{ id: extra.valor, label: extra.label, saldo: '' }] : []),
  ]
  const elegida = plano && !abierta ? opciones.find(o => o.id === valor) : undefined
  if (elegida) {
    return (
      <View accessibilityRole="radiogroup" accessibilityLabel={titulo}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Cambiar ${titulo}: ${elegida.label}${elegida.saldo ? `, saldo ${elegida.saldo}` : ''}`}
          onPress={() => setAbierta(true)}
          style={{ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[3], paddingVertical: space[2] }}
        >
          <View style={{ width: 48, height: 48, borderRadius: radii.cantidad, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 }}>
            <Landmark size={24} color={c.text} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{titulo}</Text>
            <Text style={[typeScale.cuerpoDestacado, { color: c.text }]} numberOfLines={1}>{elegida.label}</Text>
            {elegida.saldo ? <Text style={[typeScale.secundario, importe, { color: c.textSecondary }]}>{`Saldo ${elegida.saldo}`}</Text> : null}
          </View>
          <Text style={[typeScale.secundario, pesoSemibold, { color: c.brandInk }]}>Cambiar</Text>
        </Pressable>
      </View>
    )
  }
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={titulo} style={{ gap: space[1], padding: plano ? space[2] : 0 }}>
      <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{titulo}</Text>
      {!cargando && cuentas.length === 0 ? <Notice tone="info">No hay cuentas disponibles para elegir.</Notice> : null}
      {opciones.map(o => {
        const elegida = o.id === valor
        return (
          <Pressable
            key={o.id}
            accessibilityRole="radio"
            accessibilityLabel={o.saldo ? `${o.label}, saldo ${o.saldo}` : o.label}
            accessibilityState={{ checked: elegida, selected: elegida }}
            onPress={() => { setAbierta(false); onCambio(o.id) }}
            style={{
              minHeight: 56,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[3],
              paddingHorizontal: space[3] - BORDE_ELEGIDO,
              borderRadius: radii.fila,
              ...fondoElegido(c, elegida, plano ? 'transparent' : c.surface2),
            }}
          >
            <View testID={elegida ? 'marca-radio-elegida' : 'marca-radio'}>
              <MarcaRadio elegido={elegida} />
            </View>
            <Text style={{ ...(elegida ? typeScale.cuerpoDestacado : typeScale.cuerpo), flex: 1, color: elegida ? c.brandInk : c.text }}>{o.label}</Text>
            {o.saldo ? <Text style={[typeScale.secundario, importe, { color: c.textSecondary }]}>{o.saldo}</Text> : null}
          </Pressable>
        )
      })}
    </View>
  )
}
