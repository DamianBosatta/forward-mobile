import React from 'react'
import { Text, View } from 'react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, Field, FiltroChip, Notice, Segmented, type SegmentedOption } from '@/core/ui/fw'
import { useSocio } from '@/libs/api-client/socios'
import { direccionDeEntrega, nombreDelCliente, textoCondicionPago, type ClienteNombrable } from '@/features/clientes/lib/cliente'
import { AVISO_NO_COBRAR, claveCondicionPago, mismaCondicionPago } from '@/features/clientes/lib/condicionesPago'
import { Fila, textoDisponible } from '@/features/clientes/components/CreditoDelCliente'
import { METODO_ENTREGA, requiereFechaEntrega, type MetodoEntregaValue } from '@/features/ventas/lib/venta-form-retiro'
import type { CabeceraVentaEstado } from '../hooks/useCabeceraVenta'
import { TiraDeDias } from './TiraDeDias'
import { VentaDirecta } from './VentaDirecta'
import { DireccionDeEntrega } from './DireccionDeEntrega'
import { TEXTO_VENTA_DIRECTA } from '../lib/ventaDirecta'

const ENTREGAS: SegmentedOption<'1' | '2' | '3'>[] = [
  { value: '1', label: 'Logística' },
  { value: '3', label: 'Expreso' },
  { value: '2', label: 'Retiro en el local' },
]

interface Props { cliente: ClienteNombrable & { id: string }; cab: CabeceraVentaEstado }

/** Entrega de la revisión (mockup ventas-nueva-3-revisar), en línea: cliente, fecha, logística, flete, observaciones y cesión de comisión. */
export function CabeceraVenta({ cliente, cab }: Props) {
  const c = useColors()
  const socio = useSocio(cliente.id)
  const { metodoEntrega, fecha } = cab.cabecera
  // Crédito disponible (ficha del cliente, forward-system #882): solo si el servidor lo manda (null sin tope)
  // y deja ver importes (`puedeVerSaldo`; si no, llega redactado en 0). Cargando o con error, no se muestra
  // y el formulario sigue: el servidor valida el tope al guardar.
  const disponible = socio.data?.puedeVerSaldo === true && typeof socio.data.creditoDisponible === 'number' ? socio.data.creditoDisponible : null
  const titulo = (t: string) => <Text accessibilityRole="header" style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{t}</Text>
  const secundario = { ...typeScale.secundario, color: c.textSecondary }
  return (
    <View style={{ gap: space[4] }}>
      <View style={{ gap: space[1], padding: space[5], borderRadius: radii.tarjetaGrande, backgroundColor: c.surface }}>
        {titulo('Cliente')}
        {/* El cliente se muestra por su dirección de entrega y el nombre va en una línea aparte. */}
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{direccionDeEntrega(cliente)}</Text>
        {nombreDelCliente(cliente) ? <Text style={secundario}>{nombreDelCliente(cliente)}</Text> : null}
        {cab.condicion.visible ? (
          <View style={{ gap: space[2] }}>
            <Text style={secundario}>Condición de pago</Text>
            {cab.condicion.vigente === undefined ? (
              <Text style={{ ...typeScale.cuerpo, color: c.text }}>{cab.condicion.cargando ? 'Cargando…' : 'No se pudo traer la condición del cliente.'}</Text>
            ) : (
              <View accessibilityRole="radiogroup" accessibilityLabel="Condición de pago" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {cab.condicion.opciones.map((o) => (
                  <FiltroChip
                    key={claveCondicionPago(o.condicion)}
                    rol="radio"
                    label={textoCondicionPago(o.condicion) + (o.predeterminada ? ' (predeterminada)' : '')}
                    activo={mismaCondicionPago(o.condicion, cab.condicion.vigente)}
                    onPress={() => cab.condicion.elegir(o.condicion)}
                  />
                ))}
              </View>
            )}
            {cab.condicion.vigente && cab.condicion.vigente.tipo !== 'Contado' ? <Text style={secundario}>{AVISO_NO_COBRAR}</Text> : null}
          </View>
        ) : null}
        {disponible !== null ? <Fila etiqueta="Crédito disponible" valor={textoDisponible(disponible)} alerta={disponible < 0} /> : null}
      </View>
      {cab.ventaDirecta.activa || metodoEntrega === METODO_ENTREGA.RetiroEnLocal ? null : <DireccionDeEntrega dir={cab.direccion} />}
      <View style={{ gap: space[4], padding: space[5], borderRadius: radii.tarjetaGrande, backgroundColor: c.surface }}>
      {titulo('Entrega')}
      {cab.ventaDirecta.visible ? <VentaDirecta activa={cab.ventaDirecta.activa} onChange={cab.ventaDirecta.set} /> : null}
      {requiereFechaEntrega(cab.ventaDirecta.activa, metodoEntrega) ? (
        <View style={{ gap: space[2] }}>
          {titulo(metodoEntrega === METODO_ENTREGA.RetiroEnLocal ? 'Fecha de retiro' : 'Fecha de entrega')}
          {cab.calendarioError ? (
            <View style={{ gap: space[2] }}>
              <Notice tone="peligro">No se pudo traer el calendario de entregas.</Notice>
              <Button label="Reintentar" variant="secundario" onPress={cab.reintentarCalendario} />
            </View>
          ) : null}
          {fecha ? null : <Text style={secundario}>{metodoEntrega === METODO_ENTREGA.RetiroEnLocal ? 'Sin fecha: elegí el día de retiro.' : 'Sin fecha: elegí el día de entrega.'}</Text>}
          <TiraDeDias cab={cab} />
        </View>
      ) : null}
      {cab.ventaDirecta.activa ? (
        <Text style={{ ...typeScale.cuerpo, color: c.text }}>{TEXTO_VENTA_DIRECTA.fijo}</Text>
      ) : (
      <View style={{ gap: space[2] }}>
        {titulo('Logística')}
        <Segmented accessibilityLabel="Entrega" options={ENTREGAS} value={String(metodoEntrega) as '1'}
          onChange={(v) => cab.setMetodoEntrega(Number(v) as MetodoEntregaValue)} />
        {metodoEntrega === METODO_ENTREGA.RetiroEnLocal ? <Text style={secundario}>Retira en el local: sin flete.</Text> : null}
      </View>
      )}
      {metodoEntrega === METODO_ENTREGA.Logistica ? (
        <Field label="Flete ($)" prefijo="$" keyboardType="decimal-pad" alignRight value={cab.fleteTexto} onChangeText={cab.setFleteTexto}
          placeholder="0" error={cab.fleteInvalido ? 'Ingresá un importe válido.' : undefined} />
      ) : null}
      </View>
      <Field label="Observaciones" multiline maxLength={500} value={cab.observaciones} onChangeText={cab.setObservaciones}
        placeholder="Ej.: entregar por la puerta de atrás antes de las 12." />
      {cab.puedeCeder ? (
        <Field label="Ceder parte de mi comisión (%)" sufijo="%" keyboardType="decimal-pad" alignRight value={cab.cesionTexto}
          onChangeText={cab.setCesionTexto} error={cab.cesionError ?? undefined}
          help={cab.ventaDirecta.activa ? TEXTO_VENTA_DIRECTA.cesionNoPermitida : `Opcional · el pedido queda por autorizar. Tu comisión es ${cab.comision} %.`} />
      ) : null}
    </View>
  )
}
