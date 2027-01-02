import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { esqueletoDeFilas } from '@/core/ui/estados'
import { Esqueletos } from '@/core/ui/estados/Esqueletos'

import { GROSOR_CONTORNO, marcaDeContorno, importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { AvisoPagadoAlChofer, Field, MarcaDeCasilla, Notice, formatImporte } from '@/core/ui/fw'
import { mensajeDeConsulta } from '@/core/api/errores'
import { mostrarNumero } from '@/core/utils/numero'
import { formatToLocalTime } from '@/core/utils/fecha'
import { useDocumentosPendientes, type DocumentoPendiente } from '../api/cobros'
import { NOMBRE_CUENTA } from '../lib/movimientos'

interface Props {
  socioId: string
  /** Id del comprobante → monto tipeado. */
  valor: Record<string, string>
  onCambio: (valor: Record<string, string>) => void
  /** Sin comprobantes pendientes; por defecto, el texto del cliente. */
  sinPendientes?: string
}

/** "A00409", la factura o el número de la venta: como lo muestra el servidor. */
export const nombreDocumento = (d: DocumentoPendiente) =>
  d.codigoPedido ?? d.numeroFactura ?? (d.numero != null ? `N.º ${d.numero}` : d.tipo)

/** Imputación manual: los comprobantes con saldo del cliente; al elegir uno se propone su saldo pendiente. */
export function ElegirComprobantes({ socioId, valor, onCambio, sinPendientes = 'El cliente no tiene comprobantes pendientes.' }: Props) {
  const c = useColors()
  const pendientes = useDocumentosPendientes(socioId, true)

  if (pendientes.isLoading) return <Esqueletos bloques={esqueletoDeFilas(2, 64)} />
  if (pendientes.error || (!pendientes.data && pendientes.fetchStatus === 'paused')) return <Notice tone="peligro">{mensajeDeConsulta(pendientes, 'No se pudieron cargar los comprobantes pendientes.')}</Notice>
  const documentos = pendientes.data ?? []
  if (documentos.length === 0) return <Notice tone="info">{sinPendientes}</Notice>

  const alternar = (d: DocumentoPendiente) => {
    const { [d.documentoId]: elegido, ...resto } = valor
    onCambio(elegido === undefined ? { ...valor, [d.documentoId]: mostrarNumero(d.saldoPendiente) } : resto)
  }

  return (
    <View style={{ gap: space[2] }}>
      {documentos.map(d => {
        const nombre = nombreDocumento(d)
        const elegido = valor[d.documentoId] !== undefined
        return (
          <View key={d.documentoId} style={{ gap: space[2] }}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={`${nombre}, pendiente ${formatImporte(d.saldoPendiente)}`}
              accessibilityState={{ checked: elegido }}
              onPress={() => alternar(d)}
              style={{
                minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[3] - GROSOR_CONTORNO,
                borderRadius: radii.contorno,
                ...marcaDeContorno(c, elegido, c.surface),
              }}
            >
              <MarcaDeCasilla marcada={elegido} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{nombre}</Text>
                <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`${formatToLocalTime(d.fecha, 'd MMM')} · ${NOMBRE_CUENTA[d.tipoCuenta]}`}</Text>
                <AvisoPagadoAlChofer monto={d.pagadoAlChoferSinRendir} compacto />
              </View>
              <Text style={[typeScale.cuerpo, importe, { color: c.text }]}>{formatImporte(d.saldoPendiente)}</Text>
            </Pressable>
            {elegido ? (
              <Field
                label={`Monto a imputar a ${nombre}`}
                value={valor[d.documentoId]}
                onChangeText={v => onCambio({ ...valor, [d.documentoId]: v })}
                keyboardType="decimal-pad"
                alignRight
              />
            ) : null}
          </View>
        )
      })}
    </View>
  )
}
