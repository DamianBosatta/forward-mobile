import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { GROSOR_CONTORNO, marcaDeContorno, radii, space, typeScale, useColors } from '@/libs/theme'
import { pesoSemibold } from '@/core/ui/fw'
import { MarcaRadio } from '@/core/ui/fw/MarcaRadio'

/**
 * Grupo de opciones excluyentes (una por renglón, 56 de alto): condición de IVA, condición de pago.
 * `enTarjeta`: las filas con radio y check dentro de una tarjeta, como el paso Cliente de la venta
 * (formulario de cliente, propuesta "Clientes como venta"). `enPastilla`: opciones como filas en pastilla (mockups proveedores-nuevo*):
 * 56 de alto, `surfaceAlt`, la elegida con contorno y la marca invertida. Sin ninguno, los renglones de siempre (proveedores).
 */
export function OpcionesRadio<T extends string>({ titulo, opciones, valor, onChange, enTarjeta = false, enPastilla = false }: {
  titulo: string; opciones: { value: T; label: string }[]; valor: T; onChange: (v: T) => void; enTarjeta?: boolean; enPastilla?: boolean
}) {
  const c = useColors()
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={titulo} style={{ gap: space[1] }}>
      <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>{titulo}</Text>
      {enPastilla ? (
        <View style={{ gap: space[2] }}>
          {opciones.map(op => {
            const elegido = op.value === valor
            return (
              <Pressable
                key={op.value}
                accessibilityRole="radio"
                accessibilityLabel={op.label}
                accessibilityState={{ checked: elegido, selected: elegido }}
                onPress={() => onChange(op.value)}
                android_ripple={{ color: c.border }}
                style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4] - GROSOR_CONTORNO, borderRadius: radii.contorno, ...marcaDeContorno(c, elegido, c.surfaceAlt) }}
              >
                <View testID={elegido ? 'marca-radio-elegida' : undefined}>
                  <MarcaRadio elegido={elegido} />
                </View>
                <Text style={{ ...typeScale.cuerpoDestacado, color: c.text, flex: 1 }}>{op.label}</Text>
              </Pressable>
            )
          })}
        </View>
      ) : enTarjeta ? (
        <View style={{ borderRadius: radii.tarjetaPlana, backgroundColor: c.bg, overflow: 'hidden' }}>
          {opciones.map(op => {
            const elegido = op.value === valor
            return (
              <Pressable
                key={op.value}
                accessibilityRole="radio"
                accessibilityLabel={op.label}
                accessibilityState={{ checked: elegido, selected: elegido }}
                onPress={() => onChange(op.value)}
                android_ripple={{ color: c.surface2 }}
                style={{
                  minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2] - GROSOR_CONTORNO, paddingHorizontal: space[3] - GROSOR_CONTORNO,
                  borderRadius: radii.contorno, ...marcaDeContorno(c, elegido),
                }}
              >
                <View testID={elegido ? 'marca-radio-elegida' : undefined}>
                  <MarcaRadio elegido={elegido} />
                </View>
                <Text style={{ ...(elegido ? typeScale.cuerpoDestacado : typeScale.cuerpo), color: c.text, flex: 1 }}>{op.label}</Text>
              </Pressable>
            )
          })}
        </View>
      ) : (
        opciones.map(op => {
          const elegido = op.value === valor
          return (
            <Pressable
              key={op.value}
              accessibilityRole="radio"
              accessibilityLabel={op.label}
              accessibilityState={{ checked: elegido, selected: elegido }}
              onPress={() => onChange(op.value)}
              style={{
                minHeight: 56, justifyContent: 'center', paddingHorizontal: space[3] - GROSOR_CONTORNO, borderRadius: radii.contorno,
                ...marcaDeContorno(c, elegido, c.surface),
              }}
            >
              <Text style={{ ...(elegido ? typeScale.cuerpoDestacado : typeScale.cuerpo), color: c.text }}>{op.label}</Text>
            </Pressable>
          )
        })
      )}
    </View>
  )
}
