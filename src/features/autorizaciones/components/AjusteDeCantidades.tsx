import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { Button, Field } from '@/core/ui/fw'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { importe as cifras, radii, space, typeScale, useColors } from '@/libs/theme'
import { formatCantidad } from '../lib/ajustes'
import { FilaExpandible } from './FilaExpandible'

export interface LineaAjustable {
  id: string
  nombre: string
  marca?: string | null
  codigo?: string | null
  cantidad: number
  /** El problema en una línea ("Falta stock · Pidió 24 · hay 8"); null en las líneas sin problema. */
  problema?: string | null
  tono?: 'stock' | 'precio' | null
  /** Unidades a las que "Dejar en N" baja la línea (hay stock, pero menos de lo pedido). */
  dejarEn?: number | null
}

interface Props {
  /** Líneas con problema (o todas, si el servidor no ató los motivos a las líneas). */
  lineas: LineaAjustable[]
  /** El resto: quedan plegadas, igual que en el detalle. */
  sinProblema?: LineaAjustable[]
  cantidades: Record<string, string>
  errores: Record<string, string>
  onCantidad: (id: string, texto: string) => void
}

/** Cantidades del pedido dentro de la hoja "Revisar y autorizar": bajar, "Dejar en N", quitar o restaurar. Los precios no cambian. */
export function AjusteDeCantidades({ lineas, sinProblema = [], cantidades, errores, onCantidad }: Props) {
  const c = useColors()
  const [verResto, setVerResto] = useState(false)
  if (lineas.length === 0 && sinProblema.length === 0) return null

  const fila = (l: LineaAjustable) => {
    const escrito = (cantidades[l.id] ?? '').trim() !== ''
    const franja = l.tono === 'stock' ? c.danger : c.warning
    const tinte = l.tono === 'stock' ? c.chip.anulado : c.chip.porAutorizar
    return (
      <View
        key={l.id}
        testID={`ajuste-${l.id}`}
        style={[
          { gap: space[2], padding: space[3], borderRadius: radii.fila, backgroundColor: l.tono ? tinte.bg : c.surface },
          l.tono ? { borderLeftWidth: 5, borderLeftColor: franja } : null,
        ]}
      >
        <ProductoIdentidad nombre={l.nombre} marca={l.marca} codigo={l.codigo} estiloNombre={typeScale.secundario} />
        {l.problema ? <Text style={[typeScale.secundario, cifras, { color: c.text }]}>{l.problema}</Text> : null}
        <Field
          label={`Cantidad de ${l.nombre}`}
          error={errores[l.id]}
          keyboardType="decimal-pad"
          alignRight
          placeholder={formatCantidad(l.cantidad)}
          value={cantidades[l.id] ?? ''}
          onChangeText={(t) => onCantidad(l.id, t)}
          maxLength={9}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {l.dejarEn != null && !escrito ? (
            <View style={{ flexGrow: 1, flexBasis: 120 }}><Button label={`Dejar en ${formatCantidad(l.dejarEn)}`} accessibilityLabel={`Dejar ${l.nombre} en ${formatCantidad(l.dejarEn)}`} variant="secundario" onPress={() => onCantidad(l.id, formatCantidad(l.dejarEn!))} /></View>
          ) : null}
          {escrito ? (
            <View style={{ flexGrow: 1, flexBasis: 120 }}><Button label="Restaurar" accessibilityLabel={`Restaurar ${l.nombre}`} variant="secundario" onPress={() => onCantidad(l.id, '')} /></View>
          ) : null}
          {(cantidades[l.id] ?? '').trim() !== '0' ? (
            <View style={{ flexGrow: 1, flexBasis: 120 }}><Button label="Quitar" accessibilityLabel={`Quitar ${l.nombre}`} variant="peligroContorno" onPress={() => onCantidad(l.id, '0')} /></View>
          ) : null}
        </View>
      </View>
    )
  }

  return (
    <View testID="ajuste-de-cantidades" style={{ gap: space[2] }}>
      <Text accessibilityRole="header" style={[typeScale.cuerpoDestacado, { color: c.text }]}>Cantidades del pedido</Text>
      <Text style={[typeScale.secundario, { color: c.textSecondary }]}>Opcional. Podés bajar una cantidad o quitar una línea. Los precios no cambian.</Text>
      {lineas.map(fila)}
      {sinProblema.length > 0 ? (
        <>
          <FilaExpandible
            testID="ajuste-ver-sin-problema"
            rotulo={`${sinProblema.length} sin problema`}
            abierto={verResto}
            onToggle={() => setVerResto((v) => !v)}
            accessibilityLabel={verResto ? 'Ocultar los productos sin problema' : `Ver los ${sinProblema.length} productos sin problema para ajustarlos`}
          />
          {verResto ? sinProblema.map(fila) : null}
        </>
      ) : null}
    </View>
  )
}
