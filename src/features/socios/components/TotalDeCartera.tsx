import React from 'react'
import { Text, View } from 'react-native'
import { formatImporte } from '@/core/ui/fw'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { saldoEnPalabras } from '../lib/saldo'

const TITULO = { 'Me debe': 'Me deben en total', 'Le debo': 'Les debo en total', 'Al día': 'Al día' } as const

interface TotalDeCarteraProps {
  lado: 'cliente' | 'proveedor'
  /** Sin dato del servidor no hay importe (nunca un 0 inventado). */
  saldoTotal?: number | null
  total: number
  /** Solo en proveedores: lo que tenemos a favor, aparte del total; en 0 o sin dato no se muestra. */
  saldoAFavorTotal?: number | null
  /** Deuda vencida de los clientes, del servidor; sin dato no se muestra (nunca un 0 inventado). */
  vencido?: number
  testID?: string
}

/** Tarjeta de arriba de la cartera: cuánto se debe en total y cuántos son. */
export function TotalDeCartera({ lado, saldoTotal, saldoAFavorTotal, total, vencido, testID }: TotalDeCarteraProps) {
  const c = useColors()
  const saldo = typeof saldoTotal === 'number' ? saldoEnPalabras(saldoTotal, lado) : null
  // Lo que va debajo del total, cada uno con su rótulo.
  const aparte = [
    { rotulo: 'A favor', monto: saldoAFavorTotal || undefined },
    { rotulo: 'Total vencido', monto: vencido },
  ].flatMap(({ rotulo, monto }) => (typeof monto === 'number' ? [{ rotulo, monto }] : []))
  const secundario = { ...typeScale.secundario, color: c.textSecondary }
  const nombre = lado === 'cliente' ? (total === 1 ? 'cliente' : 'clientes') : total === 1 ? 'proveedor' : 'proveedores'

  return (
    <View testID={testID} style={{ marginHorizontal: space[4], marginBottom: space[2], paddingVertical: space[4], paddingHorizontal: space[5], borderRadius: radii.tarjetaGrande, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space[3] }}>
      {saldo || aparte.length > 0 ? (
        <View style={{ flex: 1 }}>
          {saldo ? <Text style={secundario}>{TITULO[saldo.palabra]}</Text> : null}
          {saldo && saldo.palabra !== 'Al día' ? (
            <Text numberOfLines={1} adjustsFontSizeToFit style={[typeScale.tituloGrande, importe, { color: c.text }]}>{formatImporte(saldo.monto)}</Text>
          ) : null}
          {aparte.map(({ rotulo, monto }) => (
            <View key={rotulo} style={{ marginTop: saldo ? space[2] : 0 }}>
              <Text style={secundario}>{rotulo}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[typeScale.cuerpoDestacado, importe, { color: c.text }]}>{formatImporte(monto)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text accessibilityLiveRegion="polite" style={secundario}>{`${total} ${nombre}`}</Text>
    </View>
  )
}
