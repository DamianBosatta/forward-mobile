import React, { useRef } from 'react'
import { Pressable, TextInput, View, type TextInputInstance, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import { Search, X } from 'lucide-react-native'
import { space, typeScale, useColors } from '@/libs/theme'

/** Botón "X" de los campos de búsqueda: solo aparece con texto, mide 44 y devuelve el foco al campo. Lo usan `CampoBuscador` y `Field` (`limpiable`). */
export function BotonLimpiar({ onPress, color, style }: { onPress: () => void; color: string; style?: StyleProp<ViewStyle> }) {
  const c = useColors()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Limpiar búsqueda"
      onPress={onPress}
      hitSlop={0}
      android_ripple={{ color: c.surfaceAlt, borderless: true, radius: space[6] }}
      style={[{ width: space[12], height: space[12], alignItems: 'center', justifyContent: 'center' }, style]}
    >
      <X size={18} color={color} />
    </Pressable>
  )
}

interface CampoBuscadorProps extends Pick<TextInputProps, 'autoFocus' | 'returnKeyType' | 'autoCapitalize' | 'onSubmitEditing' | 'onFocus' | 'onBlur'> {
  value: string
  onChangeText: (texto: string) => void
  /** Etiqueta de accesibilidad del campo. */
  label: string
  placeholder: string
  /** Caja de cada pantalla: alto, radio, borde, fondo y relleno. El campo solo pone la fila, la lupa, el texto y la "X". */
  style?: StyleProp<ViewStyle>
  /** Colores propios cuando el campo va sobre la barra superior. Por defecto, los del tema sobre superficie. */
  colores?: { icono: string; texto: string; placeholder: string; cursor?: string }
  testID?: string
  /** Lo que va a la izquierda en lugar de la lupa (la flecha de volver del buscador compacto). */
  inicio?: React.ReactNode
  /** Lo que va a la derecha de la "X" (el botón de escanear de la venta). */
  children?: React.ReactNode
}

/** Campo de búsqueda con lupa y "X" para limpiar (visible solo con texto). La única copia: todos los buscadores de la app lo usan. */
export function CampoBuscador({ value, onChangeText, label, placeholder, style, colores, testID, inicio, children, autoFocus, returnKeyType = 'search', autoCapitalize, onSubmitEditing, onFocus, onBlur }: CampoBuscadorProps) {
  const c = useColors()
  const input = useRef<TextInputInstance>(null)
  const icono = colores?.icono ?? c.textSecondary
  return (
    <View testID={testID} style={[{ flexDirection: 'row', alignItems: 'center', gap: space[2] }, style]}>
      {inicio ?? <Search size={20} color={icono} />}
      <TextInput
        ref={input}
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={colores?.placeholder ?? c.textSecondary}
        cursorColor={colores?.cursor}
        value={value}
        onChangeText={onChangeText}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize={autoCapitalize}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        onFocus={onFocus}
        onBlur={onBlur}
        style={{ ...typeScale.cuerpo, flex: 1, color: colores?.texto ?? c.text, paddingVertical: 0 }}
      />
      {value.length > 0 ? (
        <BotonLimpiar
          color={icono}
          onPress={() => {
            onChangeText('')
            input.current?.focus()
          }}
          style={{ marginRight: -space[2] }}
        />
      ) : null}
      {children}
    </View>
  )
}
