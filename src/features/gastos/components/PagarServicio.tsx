import { mensajeDeConsulta } from '@/core/api/errores'
import React, { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { radii, space, useColors } from '@/libs/theme'
import { MOTIVO_SIN_PERMISO_DE_SERVICIO, MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { Button, Field, FormContainer, Notice, PieFijo, useColumnaDeFormulario } from '@/core/ui/fw'
import { useToast } from '@/core/ui/Toast'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useCuentasDeDestino, useMediosDeCobro } from '@/features/cuentas/api/cobros'
import { useMediosOperables } from '@/features/cuentas/hooks/useMediosOperables'
import { subirComprobanteCobro } from '@/features/cuentas/api/fotos'
import { ElegirChip } from '@/features/cuentas/components/ElegirChip'
import { FotoDelCobro } from '@/features/cuentas/components/FotoDelCobro'
import { ElegirCuenta } from '@/features/tesoreria/components/ElegirCuenta'
import { MontoGrande } from '@/features/tesoreria/components/MontoGrande'
import { Esqueletos } from '@/core/ui/estados/Esqueletos'
import { useRegistrarGasto, useTiposGasto } from '../api/gastos'
import { usePuedePagarServicio } from '../lib/permiso'
import { cuerpoDelGasto, validarServicio, type FormServicio } from '../lib/servicio'
import { enPausaSinDatos } from '@/core/network/sinConexion'

const VACIO: FormServicio = { monto: '', tipoGastoId: null, descripcion: '', medioPagoId: null, cuentaOrigenId: null, comprobanteUrl: null }

/**
 * Pagar un servicio (lámina tesoreria-pagar-servicio): registra un gasto (luz, gas, alquiler, flete) con
 * `POST /gastos`. Concepto y medio salen de los catálogos del servidor; el cheque queda afuera (L22) y la
 * fecha es la de hoy (el servidor la pone). Siempre se elige la cuenta de origen: la caja es solo web y el teléfono no ofrece efectivo.
 */
export function PagarServicio({ onListo }: { onListo: () => void }) {
  const c = useColors()
  const columna = useColumnaDeFormulario()
  const toast = useToast()
  const puede = usePuedePagarServicio()
  const tipos = useTiposGasto(puede)
  const medios = useMediosDeCobro()
  const cuentas = useCuentasDeDestino(puede)
  const registrar = useRegistrarGasto()
  const [f, setF] = useState<FormServicio>(VACIO)
  // Solo los medios que este usuario puede completar (auditoría 11): quien opera su depósito no puede pagar desde un banco.
  const { operables } = useMediosOperables(medios.data, 'proveedor', f.medioPagoId)
  const [subiendo, setSubiendo] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  // Leaving with a half-filled payment asks first (MF-04); once it is saved it lets go.
  const { soltar } = useCambiosSinGuardar(f)

  const conceptos = (tipos.data ?? []).filter(t => t.activo && t.id)
  // El cheque tiene su propio flujo (L22) y la caja es solo web (decisión del dueño): acá solo transferencia y similares.
  const mediosDePago = operables.filter(m => m.activo && m.id && !m.esCheque && !m.requiereCaja)

  const enviar = () => {
    if (registrar.isPending || subiendo) return
    const falta = validarServicio(f)
    setAviso(falta)
    if (falta) return
    const concepto = conceptos.find(t => t.id === f.tipoGastoId)?.nombre ?? ''
    registrar.mutate(cuerpoDelGasto(f, concepto), {
      onSuccess: () => {
        toast.show('Pago registrado', 'success')
        soltar()
        onListo()
      },
    })
  }

  const tarjeta = { borderRadius: radii.tarjetaGrande, backgroundColor: c.surface, padding: space[5], gap: space[3] }
  // Nothing saved and no network: one notice says so, and the account pickers do not claim there are none.
  const sinSenal = [tipos, medios, cuentas].find(enPausaSinDatos)
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: space[4] }} keyboardShouldPersistTaps="handled">
        {/* Propuesta "Finanzas como venta", frames 14 y 15: monto grande y tres tarjetas sin borde. */}
        <FormContainer style={{ gap: space[4] }}>
          {tipos.isLoading || medios.isLoading ? <Esqueletos bloques={[{ alto: 76 }]} /> : null}
          {sinSenal ? <Notice tone="peligro">{mensajeDeConsulta(sinSenal, '')}</Notice> : null}
          {tipos.error ? <Notice tone="peligro">{mensajeDelServidor(tipos.error, 'No se pudieron cargar los conceptos.')}</Notice> : null}
          {medios.error ? <Notice tone="peligro">{mensajeDelServidor(medios.error, 'No se pudieron cargar los medios de pago.')}</Notice> : null}

          <MontoGrande value={f.monto} onChangeText={monto => setF(p => ({ ...p, monto }))} />
          <View testID="tarjeta-concepto" style={tarjeta}>
            <ElegirChip
              titulo="Concepto"
              tituloVisible
              conTilde
              opciones={conceptos.map(t => ({ id: t.id!, label: t.nombre ?? '' }))}
              valor={f.tipoGastoId}
              onCambio={tipoGastoId => setF(p => ({ ...p, tipoGastoId }))}
            />
            <Field label="Descripción (opcional)" value={f.descripcion} onChangeText={descripcion => setF(p => ({ ...p, descripcion }))} maxLength={200} />
          </View>
          <View testID="tarjeta-medio" style={tarjeta}>
            <ElegirChip
              titulo="Medio de pago"
              tituloVisible
              conTilde
              opciones={mediosDePago.map(m => ({ id: m.id!, label: m.nombre ?? '' }))}
              valor={f.medioPagoId}
              onCambio={id => setF(p => ({ ...p, medioPagoId: id, cuentaOrigenId: null }))}
            />
            {f.medioPagoId ? (
              <>
                {cuentas.error ? <Notice tone="peligro">{mensajeDelServidor(cuentas.error, 'No se pudieron cargar las cuentas.')}</Notice> : null}
                <ElegirCuenta titulo="Cuenta de origen" cuentas={cuentas.data ?? []} cargando={cuentas.isLoading || enPausaSinDatos(cuentas)} valor={f.cuentaOrigenId} onCambio={cuentaOrigenId => setF(p => ({ ...p, cuentaOrigenId }))} />
              </>
            ) : null}
          </View>
          <View testID="tarjeta-comprobante" style={tarjeta}>
            <FotoDelCobro que="del comprobante" url={f.comprobanteUrl} subir={subirComprobanteCobro} onUrl={comprobanteUrl => setF(p => ({ ...p, comprobanteUrl }))} onSubiendo={setSubiendo} />
          </View>
        </FormContainer>
      </ScrollView>
      {/* El aviso de qué falta y el error al guardar quedan arriba del pie, a la vista del botón (frame 15). */}
      <View style={{ backgroundColor: c.surface }}>
      <View testID="pie-columna" style={columna}>
      <PieFijo>
        {aviso || registrar.error ? (
          <View testID="pie-avisos" style={{ gap: space[2] }}>
            {aviso ? <Notice tone="advertencia">{aviso}</Notice> : null}
            {registrar.error ? <Notice tone="peligro">{mensajeDelServidor(registrar.error, 'No se pudo registrar el pago.')}</Notice> : null}
          </View>
        ) : null}
        <Button size="lg" label="Pagar un servicio" loading={registrar.isPending} disabled={registrar.isPending || subiendo || !puede} onPress={enviar} />
        {!puede ? <MotivoDeshabilitado>{MOTIVO_SIN_PERMISO_DE_SERVICIO}</MotivoDeshabilitado> : null}
      </PieFijo>
      </View>
      </View>
    </View>
  )
}
