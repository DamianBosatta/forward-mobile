import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { GROSOR_CONTORNO, importe, marcaDeContorno, radii, space, typeScale, useColors } from '@/libs/theme'
import { formatearCuit } from '@/libs/reglas/cuit'
import { StatusChip, formatImporte } from '@/core/ui/fw'
import { usePermissions } from '@/core/auth/RequirePermission'
import type { SocioListDto } from '@/libs/api-client/types'
import { direccionConLocalidad, inicialesDeDireccion } from '@/core/utils/cliente'
import { FilaDeCartera } from '@/features/socios/components/FilaDeCartera'
import { saldosEnPalabras } from '@/features/socios/lib/saldo'
import { etiquetasDeSaldoDelProveedor, FALTAN_DATOS_DE_COMPRA } from '../lib/proveedor'

interface ProveedorCardProps {
  proveedor: SocioListDto
  onPress: () => void
  /** En tablet, el proveedor abierto en el panel de la derecha. */
  seleccionado?: boolean
  /** Si viene, es la fila de la pantalla Proveedores (`FilaDeCartera`); sin él, la tarjeta para elegir a quién pagar. */
  onMenu?: () => void
  onSinTelefono?: () => void
}

const sinAccion = () => {}

/** Segunda línea en la pantalla Proveedores, repetida como subtítulo de los tres puntos. */
export function lineaDeProveedor(proveedor: SocioListDto): string {
  const lugar = direccionConLocalidad(proveedor.direccion, proveedor.localidad)
  return lugar || (proveedor.telefono?.trim() ? 'Sin dirección' : 'Sin dirección ni teléfono')
}

/**
 * Proveedor en una lista. El saldo solo con `puedeVerSaldo` y MOD_CC:read.
 */
export function ProveedorCard({ proveedor, onPress, seleccionado = false, onMenu, onSinTelefono = sinAccion }: ProveedorCardProps) {
  const c = useColors()
  const { canRead } = usePermissions()
  const cuit = proveedor.cuit?.trim() ? `CUIT ${formatearCuit(proveedor.cuit.trim())}` : 'Sin CUIT cargado'
  const verSaldo = proveedor.puedeVerSaldo && canRead('MOD_CC')

  if (onMenu) {
    const [saldo, otroSaldo] = verSaldo ? saldosEnPalabras(proveedor, 'proveedor') : [null]
    return (
      <FilaDeCartera
        titulo={proveedor.razonSocial ?? ''}
        linea2={lineaDeProveedor(proveedor)}
        nombre={proveedor.razonSocial ?? ''}
        telefono={proveedor.telefono}
        saldo={saldo}
        otroSaldo={otroSaldo}
        extra={proveedor.requiereCompletar ? (
          <View testID="chips-proveedor" style={{ flexDirection: 'row' }}>
            <StatusChip estado="porAutorizar" label={FALTAN_DATOS_DE_COMPRA} />
          </View>
        ) : null}
        detalleAccesible={proveedor.requiereCompletar ? FALTAN_DATOS_DE_COMPRA : undefined}
        seleccionado={seleccionado}
        onPress={onPress}
        onMenu={onMenu}
        onSinTelefono={onSinTelefono}
      />
    )
  }
  // Elegir a quién pagar es de Cuentas, que conserva sus palabras ("Le debemos").
  const saldos = verSaldo ? etiquetasDeSaldoDelProveedor(proveedor) : []
  const secundario = (t: string) => <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{t}</Text>

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[proveedor.razonSocial, proveedor.requiereCompletar && 'faltan datos', ...saldos.map((s) => `${s.etiqueta} ${formatImporte(s.monto)}`)].filter(Boolean).join(', ')}
      accessibilityState={{ selected: seleccionado }}
      onPress={onPress}
      android_ripple={{ color: c.surface2 }}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space[3],
        minHeight: 64,
        marginHorizontal: space[4],
        paddingVertical: space[3] - GROSOR_CONTORNO,
        paddingLeft: space[4] - GROSOR_CONTORNO,
        paddingRight: space[2] - GROSOR_CONTORNO,
        overflow: 'hidden',
        ...marcaDeContorno(c, seleccionado, c.surface),
        marginBottom: space[2],
        borderRadius: radii.tarjetaPlana,
      }}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{inicialesDeDireccion(proveedor.razonSocial ?? '')}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{proveedor.razonSocial}</Text>
        <Text numberOfLines={1} style={{ ...typeScale.secundario, color: c.textSecondary }}>{cuit}</Text>
        {proveedor.requiereCompletar ? (
          // MC-7: la falta de datos es un aviso (ámbar), no un estado "pendiente"; va en su renglón.
          <View testID="chips-proveedor" style={{ marginTop: space[2], flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[1] }}>
            <StatusChip estado="porAutorizar" label={FALTAN_DATOS_DE_COMPRA} />
          </View>
        ) : null}
        {saldos.length > 0 ? (
          // MC-7/MP-18: el saldo en su propio renglón, pegado a la izquierda.
          <View style={{ marginTop: space[2] }}>
            {saldos.map(({ etiqueta, monto }) => (
              <View key={etiqueta} testID="saldo-proveedor" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space[1] }}>
                {secundario(etiqueta)}
                {etiqueta !== 'Al día' ? <Text style={[typeScale.cuerpoDestacado, importe, { color: c.text }]}>{formatImporte(monto)}</Text> : null}
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}
