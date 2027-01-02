import { mensajeDeConsulta } from '@/core/api/errores'
import React, { useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { ArrowDown } from 'lucide-react-native'
import { TildeDeExito } from '@/core/ui/fw/TildeDeExito'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import { leerBorrador } from '@/core/borradores/almacen'
import type { ResumenDeBorrador } from '@/core/borradores/salidaConTrabajo'
import { useBorradorLocal } from '@/core/borradores/useBorradorLocal'
import { AvisoDeBorrador } from '@/core/borradores/AvisoDeBorrador'
import { useDebouncedValue } from '@/core/hooks/useDebouncedValue'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { MOTIVO_SIN_PERMISO_DE_TRANSFERENCIA, MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { Button, Field, FormContainer, Notice, PieFijo, TopBar, formatImporte, useColumnaDeFormulario, useInsetInferior } from '@/core/ui/fw'
import { usePermissions } from '@/core/auth/RequirePermission'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { leerNumero } from '@/core/utils/numero'
import { mensajeDeEscala } from '@/libs/reglas/dinero'
import { useCuentasPropias, type CuentaParaCobrar } from '@/features/cuentas/api/cobros'
import { useRegistrarMovimientoInterno, useSaldoRestante, useTiposMovimientoInterno, type SaldoRestante } from '../api/movimientosInternos'
import { ElegirChip } from '@/features/cuentas/components/ElegirChip'
import { ElegirCuenta } from './ElegirCuenta'
import { MontoGrande } from './MontoGrande'
import { Esqueletos } from '@/core/ui/estados/Esqueletos'
import { enPausaSinDatos } from '@/core/network/sinConexion'

/** Valor de "Hacia" cuando la plata sale del sistema (un retiro): el servidor no recibe destino. */
export const SIN_DESTINO = 'sin-destino'

/** Aclaración de la lámina ModTransferencia: un cliente que paga por transferencia se carga como cobro. */
export const AVISO_COBRO_DE_CLIENTE = 'Si un cliente te transfirió, cargalo con "Cobrar" desde su ficha.'

/** Línea de la lámina tesoreria-transferencia: dice por qué no aparecen clientes ni cartera de cheques. */
export const AVISO_SOLO_CUENTAS_PROPIAS = 'Solo se eligen cuentas propias: los clientes y la cartera de cheques no aparecen.'

/** Un solo borrador de transferencia por usuario (cada pantalla abierta es la misma operación). */
export const CLAVE_BORRADOR_TRANSFERENCIA = 'transferencia'
export const RUTA_TRANSFERENCIA = '/(tabs)/tesoreria/transferencia'

interface BorradorDeTransferencia { tipoId: string | null; origen: string | null; destino: string | null; monto: string; observaciones: string; operacion: string; retira: string }
const VACIA: BorradorDeTransferencia = { tipoId: null, origen: null, destino: null, monto: '', observaciones: '', operacion: '', retira: '' }
/** Hay algo cargado que se pierde al irse. */
const hayDatosEnTransferencia = (b: BorradorDeTransferencia) => !!(b.tipoId || b.origen || b.destino || b.monto || b.observaciones || b.operacion || b.retira)

/** Espera antes de preguntar el saldo que queda, para no pedirlo con cada tecla del monto. */
const ESPERA_SALDO_MS = 400

/** El N.º de operación no tiene campo en el servidor: viaja delante de la nota, como "Op. 123 · nota". */
export function observacionesConOperacion(operacion: string, nota: string): string | null {
  const op = operacion.trim()
  const texto = nota.trim()
  return [op ? `Op. ${op}` : '', texto].filter(Boolean).join(' · ') || null
}

/**
 * Movimiento entre cuentas propias (lámina Transferencia): tipo del catálogo, desde, hacia, monto
 * y observaciones. Sin destino la plata sale del sistema y hay que decir quién se la lleva.
 * Las cuentas salen de la lista liviana (`propias/para-cobrar`, sin saldos; con un servidor anterior,
 * de `propias` con su saldo) y lo que queda en la de origen lo calcula el servidor (`saldo-restante`).
 */
/** `onVolver`: con él la pantalla dibuja la barra y su flecha pasa por el mismo aviso «¿Querés guardar antes de salir?». */
export function Transferencia({ onListo, onVolver }: { onListo: () => void; onVolver?: () => void }) {
  const c = useColors()
  const columna = useColumnaDeFormulario()
  const tipos = useTiposMovimientoInterno()
  const { canRead, canDo } = usePermissions()
  // Como la web: sin MOD_PAGOS:Create el botón no desaparece, se deshabilita y dice por qué.
  const puedeRegistrar = canDo('MOD_PAGOS', 'create')
  const cuentas = useCuentasPropias(puedeRegistrar, canRead('MOD_CC'))
  const registrar = useRegistrarMovimientoInterno()
  // Lo que quedó a medias, si no venció: el formulario arranca ahí, no vacío.
  const [previo] = useState(() => leerBorrador<BorradorDeTransferencia>(CLAVE_BORRADOR_TRANSFERENCIA)?.valor ?? null)
  const inicial = previo ?? VACIA
  const [tipoId, setTipoId] = useState<string | null>(inicial.tipoId)
  const [origen, setOrigen] = useState<string | null>(inicial.origen)
  const [destino, setDestino] = useState<string | null>(inicial.destino)
  const [monto, setMonto] = useState(inicial.monto)
  const [observaciones, setObservaciones] = useState(inicial.observaciones)
  const [operacion, setOperacion] = useState(inicial.operacion)
  const [retira, setRetira] = useState(inicial.retira)
  const [aviso, setAviso] = useState<string | null>(null)
  const [hecho, setHecho] = useState(false)
  const montoConsultado = useDebouncedValue(leerNumero(monto), ESPERA_SALDO_MS)
  const restante = useSaldoRestante(origen, montoConsultado, canRead('MOD_CC'))

  // Borrador local: se guarda mientras se carga (y al salir) y se borra al registrar o descartar.
  const valor: BorradorDeTransferencia = { tipoId, origen, destino, monto, observaciones, operacion, retira }
  const hayDatos = hayDatosEnTransferencia(valor)
  const borradorLocal = useBorradorLocal<BorradorDeTransferencia>(CLAVE_BORRADOR_TRANSFERENCIA, valor, hayDatos, { activo: !hecho })
  const descartar = () => {
    borradorLocal.borrar()
    setTipoId(null); setOrigen(null); setDestino(null); setMonto(''); setObservaciones(''); setOperacion(''); setRetira(''); setAviso(null)
  }
  // Plata: una cuenta retomada que ya no existe entre las propias se saca (no se manda a una cuenta que hoy no está).
  const [cuentasQuitadas, setCuentasQuitadas] = useState(false)
  useEffect(() => {
    if (!previo || !cuentas.data) return
    const ids = new Set(cuentas.data.map(k => k.id))
    const sinOrigen = !!origen && !ids.has(origen)
    const sinDestino = !!destino && destino !== SIN_DESTINO && !ids.has(destino)
    if (sinOrigen) setOrigen(null)
    if (sinDestino) setDestino(null)
    if (sinOrigen || sinDestino) setCuentasQuitadas(true)
  }, [cuentas.data]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (hecho) borradorLocal.borrar() }, [hecho]) // eslint-disable-line react-hooks/exhaustive-deps
  // Lo que muestra el aviso de salida: origen → destino (por nombre) y el monto cargado. La línea que falta no se muestra.
  const resumenDeTransferencia = (): ResumenDeBorrador => {
    const nombre = (id: string | null) => (id ? cuentas.data?.find(k => k.id === id)?.nombre : undefined)
    const de = nombre(origen)
    const a = nombre(destino)
    const importeCargado = leerNumero(monto)
    return { etiqueta: 'Transferencia', principal: de && a ? `${de} → ${a}` : de ?? a, monto: importeCargado && importeCargado > 0 ? importeCargado : undefined, retomaEn: 'Tesorería' }
  }
  // Con algo cargado, irse pregunta siempre «¿Querés guardar antes de salir?»; registrada (`hecho`) no hay nada que perder.
  const salida = useCambiosSinGuardar(valor, { activo: !hecho, hayDatos, ruta: RUTA_TRANSFERENCIA, borrador: { guardar: borradorLocal.guardarAhora, descartar: borradorLocal.borrar, resumen: resumenDeTransferencia } })

  const barra = onVolver ? <TopBar title="Transferencia entre cuentas" leading={{ kind: 'atras', onPress: () => salida.atras(onVolver) }} /> : null
  if (hecho) return <View style={{ flex: 1 }}>{barra}<MovimientoRegistrado onVolver={onListo} /></View>

  const enviar = () => {
    if (registrar.isPending) return
    const n = leerNumero(monto)
    // La misma escala que guarda la base (numeric(18,2), X10): el servidor rechazaría 10,555.
    const escala = n === null ? null : mensajeDeEscala(n, 'El monto')
    const falta =
      !tipoId ? 'Elegí el tipo de movimiento.'
      : !origen ? 'Elegí la cuenta de origen.'
      : !destino ? 'Elegí la cuenta de destino (o que la plata sale).'
      : n === null || n <= 0 ? 'Ingresá el monto.'
      : escala ? `${escala}.`
      : destino === SIN_DESTINO && !retira.trim() ? 'Decí quién se lleva la plata.'
      : null
    setAviso(falta)
    if (falta || !tipoId || !origen || n === null) return
    const sale = destino === SIN_DESTINO
    registrar.mutate(
      {
        tipoMovimientoInternoId: tipoId,
        cuentaOrigenId: origen,
        cuentaDestinoId: sale ? null : destino,
        monto: n,
        observaciones: observacionesConOperacion(operacion, observaciones),
        retiradoPorNombre: sale ? retira.trim() : null,
      },
      { onSuccess: () => setHecho(true) },
    )
  }

  // El servidor no acepta la cartera de cheques ni la caja de efectivo en una transferencia
  // (useCuentasPropias ya las saca).
  const propias: CuentaParaCobrar[] = cuentas.data ?? []
  const nombreOrigen = propias.find(k => k.id === origen)?.nombre
  const tarjeta = { borderRadius: radii.tarjetaGrande, backgroundColor: c.surface }
  // Nothing saved and no network: one notice says so, and the account pickers do not claim there are none.
  const sinSenal = [tipos, cuentas].find(enPausaSinDatos)
  return (
    <View style={{ flex: 1 }}>
      {barra}
      <ScrollView contentContainerStyle={{ padding: space[4] }} keyboardShouldPersistTaps="handled">
        {/* Propuesta "Finanzas como venta", frames 10 a 12: monto grande y tarjetas sin borde, como Entrega y facturación de la venta. */}
        <FormContainer style={{ gap: space[4] }}>
          {borradorLocal.retomado ? <AvisoDeBorrador que="la transferencia" cambios={cuentasQuitadas ? ['Sacamos una cuenta que ya no está disponible.'] : []} onDescartar={descartar} /> : null}
          {tipos.isLoading || cuentas.isLoading ? <Esqueletos bloques={[{ alto: 76 }]} /> : null}
          {sinSenal ? <Notice tone="peligro">{mensajeDeConsulta(sinSenal, '')}</Notice> : null}
          {tipos.error ? <Notice tone="peligro">{mensajeDelServidor(tipos.error, 'No se pudieron cargar los tipos.')}</Notice> : null}
          {cuentas.error ? <Notice tone="peligro">{mensajeDelServidor(cuentas.error, 'No se pudieron cargar las cuentas.')}</Notice> : null}

          {/* Lo que queda en la cuenta de origen (lo calcula el servidor) va justo debajo del monto (frame 11). */}
          <View testID="bloque-monto" style={{ gap: space[2] }}>
            <MontoGrande value={monto} onChangeText={setMonto} />
            {restante.data && nombreOrigen && restante.data.monto === leerNumero(monto) ? <SaldoQueQueda saldo={restante.data} cuenta={nombreOrigen} /> : null}
          </View>

          <View testID="tarjeta-tipo" style={{ ...tarjeta, padding: space[5] }}>
            <ElegirChip
              titulo="Tipo"
              tituloVisible
              opciones={(tipos.data ?? []).filter(t => t.activo && t.id).map(t => ({ id: t.id!, label: t.nombre ?? '' }))}
              valor={tipoId}
              onCambio={setTipoId}
              conTilde
            />
          </View>

          {/* "Desde → Hacia" en una tarjeta conectada; elegida, "Desde" se pliega a una fila con "Cambiar" (frame 11). */}
          <View testID="tarjeta-cuentas" style={{ ...tarjeta, overflow: 'hidden' }}>
            <ElegirCuenta plano titulo="Desde" cuentas={propias} cargando={cuentas.isLoading || enPausaSinDatos(cuentas)} valor={origen} onCambio={id => { setOrigen(id); if (id === destino) setDestino(null) }} />
            <View style={{ height: 1, backgroundColor: c.surface2, justifyContent: 'center', alignItems: 'flex-end', paddingRight: space[6] }}>
              <View
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceAlt }}
              >
                <ArrowDown size={16} color={c.textSecondary} strokeWidth={2} />
              </View>
            </View>
            <ElegirCuenta
              plano
              titulo="Hacia"
              cargando={cuentas.isLoading || enPausaSinDatos(cuentas)}
              cuentas={propias.filter(k => k.id !== origen)}
              valor={destino}
              onCambio={setDestino}
              extra={{ valor: SIN_DESTINO, label: 'Ninguna: la plata sale (retiro)' }}
            />
            {destino === SIN_DESTINO ? (
              <View style={{ paddingHorizontal: space[2], paddingBottom: space[3] }}>
                <Field label="Quién se la lleva" value={retira} onChangeText={setRetira} />
              </View>
            ) : null}
          </View>

          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{AVISO_SOLO_CUENTAS_PROPIAS}</Text>
          <View style={{ ...tarjeta, padding: space[5], gap: space[3] }}>
            <Field label="N.º de operación (opcional)" value={operacion} onChangeText={setOperacion} />
            <Field label="Observaciones (opcional)" value={observaciones} onChangeText={setObservaciones} maxLength={280} />
          </View>
          <Notice tone="info">{AVISO_COBRO_DE_CLIENTE}</Notice>
        </FormContainer>
      </ScrollView>
      {/* Acción primaria fija abajo; el aviso de qué falta y el error quedan arriba, a la vista del botón (frame 12). */}
      <View style={{ backgroundColor: c.surface }}>
      <View testID="pie-columna" style={columna}>
      <PieFijo>
        {aviso || registrar.error ? (
          <View testID="pie-avisos" style={{ gap: space[2] }}>
            {aviso ? <Notice tone="advertencia">{aviso}</Notice> : null}
            {registrar.error ? <Notice tone="peligro">{mensajeDelServidor(registrar.error, 'No se pudo registrar el movimiento.')}</Notice> : null}
          </View>
        ) : null}
        <Button size="lg" label="Registrar transferencia" loading={registrar.isPending} disabled={registrar.isPending || !puedeRegistrar} onPress={enviar} />
        {!puedeRegistrar ? <MotivoDeshabilitado>{MOTIVO_SIN_PERMISO_DE_TRANSFERENCIA}</MotivoDeshabilitado> : null}
      </PieFijo>
      </View>
      </View>
    </View>
  )
}

/** Movimiento registrado (frame 13, como "Venta guardada"): ícono grande, título y explicación; "Volver" en el pie. */
function MovimientoRegistrado({ onVolver }: { onVolver: () => void }) {
  const insetInferior = useInsetInferior()
  const c = useColors()
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: space[4], paddingBottom: space[4] + insetInferior, paddingTop: space[12], alignItems: 'center', gap: space[3] }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <TildeDeExito testID="listo-icono" />
        </View>
        <Text accessibilityRole="header" style={{ ...typeScale.tituloTarjeta, color: c.text, textAlign: 'center' }}>Movimiento registrado</Text>
        <Text style={{ ...typeScale.cuerpo, color: c.textSecondary, textAlign: 'center' }}>Los saldos de las cuentas ya están actualizados.</Text>
      </ScrollView>
      <PieFijo>
        <Button size="lg" label="Volver" onPress={onVolver} />
      </PieFijo>
    </View>
  )
}

/** "Te quedan $ X en la caja", o el aviso si la cuenta queda en negativo. */
function SaldoQueQueda({ saldo, cuenta }: { saldo: SaldoRestante; cuenta: string }) {
  const importe = formatImporte(saldo.saldoRestante, { moneda: saldo.moneda })
  return saldo.saldoRestante < 0
    ? <Notice tone="peligro">{`${cuenta} queda en ${importe}.`}</Notice>
    : <Notice tone="exito">{`Te quedan ${importe} en ${cuenta}.`}</Notice>
}
