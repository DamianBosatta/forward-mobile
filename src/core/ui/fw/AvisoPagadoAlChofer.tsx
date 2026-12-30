import React from 'react'
import { Text, View } from 'react-native'
import { Clock } from 'lucide-react-native'
import { FONT, importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { formatImporte } from './formatImporte'

interface AvisoPagadoAlChoferProps {
  /** `pagadoAlChoferSinRendir` tal como llega de la API: null, ausente o 0 no muestran nada. */
  monto?: number | null
  /** `cliente` (por defecto): lo que el cliente o el pedido ya pagó al chofer. `pago`: la línea de ese pago, que todavía no bajó la deuda. */
  variante?: 'cliente' | 'pago'
  /** En filas de lista: una línea chica, sin caja. */
  compacto?: boolean
  testID?: string
}

/** Hay algo para avisar: un monto positivo. */
export function hayPagadoSinRendir(monto?: number | null): monto is number {
  return monto != null && Number.isFinite(monto) && monto > 0
}

/** El texto del aviso para el cliente, también para el lector de pantalla de una fila. */
export function textoPagadoAlChofer(monto: number): string {
  return `Ya pagó ${formatImporte(monto)} al chofer, falta rendir`
}

/**
 * Aviso único de "ya pagó al chofer, falta rendir". El saldo de la pantalla llega de la API tal cual y
 * no se le resta nada: esto solo informa que hay plata en la calle. Ícono y texto, nunca solo color.
 */
export function AvisoPagadoAlChofer({ monto, variante = 'cliente', compacto = false, testID }: AvisoPagadoAlChoferProps) {
  const c = useColors()
  if (!hayPagadoSinRendir(monto)) return null

  const texto =
    variante === 'pago'
      ? `Falta rendir: todavía no bajó la deuda · ${formatImporte(monto)}`
      : textoPagadoAlChofer(monto)

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={texto}
      style={
        compacto
          ? { flexDirection: 'row', alignItems: 'center', gap: space[1] }
          : {
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: space[2],
              paddingVertical: space[2],
              paddingHorizontal: space[3],
              borderRadius: radii.tarjetaPlana,
              borderWidth: 1,
              borderColor: c.border,
              backgroundColor: c.surface,
            }
      }
    >
      <Clock size={compacto ? 14 : 18} color={c.info} strokeWidth={2.5} />
      <Text
        style={{ ...(compacto ? typeScale.etiqueta : typeScale.secundario), ...importe, fontFamily: FONT.bold, fontWeight: '700', color: c.text, flexShrink: 1 }}
      >
        {texto}
      </Text>
    </View>
  )
}
