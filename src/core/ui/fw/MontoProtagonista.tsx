import React from 'react'
import { Text, type TextProps } from 'react-native'
import { importe, typeScale } from '@/libs/theme'

interface MontoProtagonistaProps extends Omit<TextProps, 'children' | 'numberOfLines' | 'adjustsFontSizeToFit'> {
  /** The formatted amount (e.g. `formatImporte(...)`). */
  children: string
  color: string
}

/**
 * The big hero amount of a card. One line always: with a large system font it shrinks to fit instead of
 * splitting mid-number ("$ 2.959.74 / 7,20"). Tabular figures.
 */
export function MontoProtagonista({ children, color, style, ...rest }: MontoProtagonistaProps) {
  return (
    <Text {...rest} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[typeScale.numeroProtagonista, importe, { color }, style]}>
      {children}
    </Text>
  )
}
