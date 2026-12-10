import React, { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { BottomSheet, Button, Field, Notice } from '@/core/ui/fw'
import { ProductoIdentidad } from '@/core/ui/fw/ProductoIdentidad'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { VentaCambioError, esConflictoDeVenta, useAutorizarVenta, useRechazarAutorizacion } from '@/libs/api-client/ventas'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { leerDescuentoAdicional } from '../lib/descuentoAdicional'
import { formatCantidad, type CambioDeLinea } from '../lib/ajustes'
import type { AjusteDeLinea } from '@/libs/api-client/autorizar-venta'
import { AjusteDeCantidades, type LineaAjustable } from './AjusteDeCantidades'

const MENSAJE_CONFLICTO = 'Otra persona modificó o resolvió esta venta mientras la veías. Se actualizó: revisala antes de decidir.'

export type Decision = 'autorizar' | 'rechazar'

interface Props {
  decision: Decision | null
  ventaId: string
  /** Dirección y nombre del cliente, para que se sepa sobre qué venta se decide. */
  cliente: string
  /** Versión del detalle que se está viendo; sin ella se pide al servidor. */
  version?: number
  /** Fecha de modificación de la bandeja: si la venta cambió después, el servidor no se toca. */
  fechaPendiente?: string
  /** Con margen en amarillo la razón es obligatoria (la exige el servidor). */
  razonObligatoria?: boolean
  /** Ofrece el descuento adicional al autorizar (el detalle; la bandeja solo confirma). */
  ofrecerDescuento?: boolean
  /** Mientras se vuelve a pedir la venta no se decide: la versión puede estar vieja. */
  bloqueado?: boolean
  /** La venta cambió desde que se cargó la bandeja: la hoja se cierra y se avisa por acá. */
  /** Solo el detalle edita líneas: bajar o quitar. Sin ellas la hoja autoriza igual que siempre. */
  ajustes?: AjusteDeLinea[]
  /** Lo que cambia, para mostrarlo antes de confirmar. */
  cambios?: CambioDeLinea[]
  /** Motivo por el que no se puede autorizar con esas cantidades (por ejemplo, quitó todas las líneas). */
  bloqueoDeAjustes?: string | null
  /** Líneas con problema que se ajustan acá (la lámina: las cantidades se tocan en la hoja, no en el detalle). */
  lineasAjustables?: LineaAjustable[]
  lineasSinProblema?: LineaAjustable[]
  cantidades?: Record<string, string>
  erroresDeCantidad?: Record<string, string>
  onCantidad?: (id: string, texto: string) => void
  /** Avisa que la decisión salió (`true`) o que falló (`false`); si sale bien o se cierra la hoja, avisan `onHecho` y `onClose`. */
  onEnviando?: (enviando: boolean) => void
  onConflicto?: (mensaje: string) => void
  onClose: () => void
  onHecho?: () => void
}

/**
 * Confirmación de la decisión. Rechazar pide el motivo (obligatorio: vuelve al vendedor).
 * Autorizar pide confirmación y una razón, obligatoria solo con margen en amarillo.
 */
export function DecisionSheet({ decision, ventaId, cliente, version, fechaPendiente, razonObligatoria = false, ofrecerDescuento = false, bloqueado = false, ajustes, cambios = [], bloqueoDeAjustes = null, lineasAjustables = [], lineasSinProblema = [], cantidades = {}, erroresDeCantidad = {}, onCantidad, onEnviando, onConflicto, onClose, onHecho }: Props) {
  const c = useColors()
  const [texto, setTexto] = useState('')
  const [descuento, setDescuento] = useState('')
  const conDescuento = ofrecerDescuento && decision === 'autorizar'
  const adicional = conDescuento ? leerDescuentoAdicional(descuento) : { valor: null }
  const autorizar = useAutorizarVenta()
  const rechazar = useRechazarAutorizacion()
  const m = decision === 'rechazar' ? rechazar : autorizar
  const obligatorio = decision === 'rechazar' || razonObligatoria
  const bloqueaAjustes = decision === 'autorizar' && !!bloqueoDeAjustes
  const falta = (obligatorio && texto.trim().length === 0) || !!adicional.error || bloqueaAjustes

  const cerrar = () => {
    setTexto('')
    setDescuento('')
    autorizar.reset()
    rechazar.reset()
    onClose()
  }
  const listo = {
    onSuccess: () => { cerrar(); onHecho?.() },
    onError: (e: unknown) => {
      onEnviando?.(false)
      if (!esConflictoDeVenta(e)) return
      cerrar()
      onConflicto?.(e instanceof VentaCambioError ? e.message : MENSAJE_CONFLICTO)
    },
  }
  const confirmar = () => {
    if (falta) return
    onEnviando?.(true)
    if (decision === 'rechazar') rechazar.mutate({ id: ventaId, version, fechaPendiente, motivo: texto }, listo)
    else autorizar.mutate({ id: ventaId, version, fechaPendiente, razon: texto, descuentoAdicionalPorcentaje: adicional.valor, ajustes }, listo)
  }

  const esRechazo = decision === 'rechazar'
  const conCambios = !esRechazo && cambios.length > 0
  const editaCantidades = !esRechazo && !!onCantidad
  return (
    <BottomSheet visible={decision !== null} onClose={cerrar} accessibilityLabel={esRechazo ? 'Rechazar venta' : 'Autorizar venta'}>
      <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>{esRechazo ? 'Rechazar venta' : 'Autorizar venta'}</Text>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space[4] }}>
      <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{cliente}</Text>
      <Text style={[typeScale.cuerpo, { color: c.text }]}>
        {esRechazo
          ? 'La venta vuelve al vendedor con el motivo a la vista y no reserva stock.'
          : 'La venta queda confirmada y reserva el stock.'}
      </Text>
      {editaCantidades ? (
        <AjusteDeCantidades lineas={lineasAjustables} sinProblema={lineasSinProblema} cantidades={cantidades} errores={erroresDeCantidad} onCantidad={onCantidad!} />
      ) : null}
      {!esRechazo && cambios.length > 0 ? (
        // Frame 21: los cambios del pedido en una tarjeta gris.
        <View accessible accessibilityLabel="Cambios en el pedido" style={{ gap: space[1], padding: space[3], borderRadius: radii.fila, backgroundColor: c.surface2 }}>
          <Text style={[typeScale.cuerpoDestacado, { color: c.text }]}>Al autorizar, el pedido queda así</Text>
          {cambios.map((x) => (
            <View key={x.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space[2] }}>
              <View style={{ flex: 1 }}><ProductoIdentidad nombre={x.nombre} marca={x.marca} codigo={x.codigo} estiloNombre={typeScale.secundario} /></View>
              <Text style={[typeScale.secundario, { color: c.text }]}>{x.despues === 0 ? 'quitado' : `${formatCantidad(x.antes)} → ${formatCantidad(x.despues)}`}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {bloqueaAjustes ? <Notice tone="peligro">{bloqueoDeAjustes}</Notice> : null}
      <Field
        label={esRechazo ? 'Motivo del rechazo · obligatorio' : razonObligatoria ? 'Razón para autorizar · obligatoria' : 'Razón para autorizar (opcional)'}
        help={esRechazo ? undefined
          : razonObligatoria ? 'Se pide porque hay margen en amarillo. Queda guardada en la venta.'
          // El servidor reevalúa el piso con el descuento: si deja líneas en amarillo, pide la razón.
          : adicional.valor !== null ? 'Si el descuento deja líneas por debajo del piso, la razón es obligatoria.'
          : undefined}
        value={texto}
        onChangeText={setTexto}
        maxLength={500}
      />
      {conDescuento ? (
        <Field
          label="Descuento adicional al autorizar (opcional)"
          help="No cambia la comisión del vendedor: se calcula sobre el precio previo."
          error={adicional.error}
          placeholder="%"
          sufijo="%"
          keyboardType="decimal-pad"
          value={descuento}
          onChangeText={setDescuento}
          maxLength={6}
        />
      ) : null}
      {m.isError ? <Notice tone="peligro">{mensajeDelServidor(m.error, 'No se pudo guardar la decisión.')}</Notice> : null}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <View style={{ flex: 1 }}><Button label="Cancelar" variant="secundario" onPress={cerrar} /></View>
        <View style={{ flex: 1 }}>
          <Button
            label={esRechazo ? 'Rechazar' : conCambios ? 'Autorizar con cambios' : 'Autorizar'}
            variant={esRechazo ? 'peligro' : 'primario'}
            disabled={falta || bloqueado}
            loading={m.isPending}
            onPress={confirmar}
          />
        </View>
      </View>
    </BottomSheet>
  )
}
