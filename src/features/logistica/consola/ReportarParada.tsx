import React, { useEffect, useRef, useState } from 'react'
import { Modal, ScrollView, Text, View } from 'react-native'
import { importe, space, typeScale, useColors } from '@/libs/theme'
import { Check, Clock, Plus } from 'lucide-react-native'
import { BottomSheet, Button, Field, Notice, OptionCard, PieFijo, TopBar, formatImporte, useColumnaDeFormulario } from '@/core/ui/fw'
import { safeHaptics } from '@/core/utils/haptics'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import { MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import type { ParadaDto } from '@/libs/api-client/types'
import { useLineasParada, useMediosCobroChofer } from '@/libs/api-client/logistica'
import { leerNumero } from '@/core/utils/numero'
import { redondear2 } from '@/libs/reglas/dinero'
import { DETALLE_MOTIVO_NO_ENTREGA, MOTIVOS_NO_ENTREGA } from './hojaDeRuta'
import { etiquetaNota, importeParada } from './cobroParada'
import { armarEntrega, filasDeDevolucion, montoDeLinea, razonPendiente, topesPorLinea, type EntregaArmada, type FormEntrega } from './entrega'
import { razonCobro, razonDevolucionPaso, razonConfirmar, avisoDeCobro, cobroMuyDeMas, comparacionDeCobro, faltaACuenta, posicionDePaso, sinCobroDeDinero, totalRepartido, type ContextoCobro, type Paso } from './pasosEntrega'
import { FotoEntrega } from './FotoEntrega'
import { FirmarRemito } from './FirmarRemito'
import { enPausaSinDatos } from '@/core/network/sinConexion'
import { CobroEnEntrega } from './CobroEnEntrega'
import { DevolucionEnEntrega, DevolucionEnviada, EleccionDevolucion } from './DevolucionEnEntrega'
import { PasosDeEntrega } from './PasosDeEntrega'
import { ContadorCobro } from './ContadorCobro'
import { ResumenEntrega } from './ResumenEntrega'
import { borrarFotoPendiente } from '../cola/fotoPendiente'

export type ReporteParada =
  /** `fotoRemitoPendiente` (MR-05): la foto del remito quedó en el teléfono sin subir; la entrega va a la cola con ella. */
  | { entregado: true; entrega: EntregaArmada; fotoRemitoPendiente?: string }
  | { entregado: false; motivoRechazo?: string; observaciones?: string; evidenciaUrl?: string }

interface Props {
  /** La hoja de la parada: las líneas a devolver se piden por la hoja, no por la venta. */
  hojaDeRutaId: string
  parada: ParadaDto
  numero: number
  enviando: boolean
  error: string | null
  /** El interruptor `ExigirFotoRemitoAlEntregar` del servidor (viene en la hoja). */
  exigeFotoRemito: boolean
  /** Lo decide la pantalla "Llegué": "Entregué todo" o "No pude entregar". */
  resultadoInicial?: Resultado
  onCerrar: () => void
  onConfirmar: (r: ReporteParada) => void
  /** "Volver más tarde" desde "Cerrado o sin nadie": la parada sigue pendiente. Sin esto (solo lectura) no se ofrece. */
  onVolverMasTarde?: () => void
}

export type Resultado = 'entregado' | 'noEntregado'

// Tope de ReportarResultadoParadaCommand, por donde pasan la entrega y la no entrega.
const LARGO_OBSERVACIONES = 500

const formVacio = (): FormEntrega => ({
  receptor: '', observaciones: '', remitoUrl: null, remitoLocal: null, lineas: [], devolucion: {}, devolucionPorLinea: {},
})

const TITULO_PASO: Record<Paso, string> = { devolucion: 'Devoluciones', cobro: 'Cobro', confirmar: 'Cerrar entrega' }

/**
 * Láminas chofer-03 a chofer-05 de la entrega: devoluciones, cobro y cerrar la entrega (llegué es el paso 1 y
 * vive afuera). Todo lo cargado vive acá: volver no pierde nada. Se cierra una sola vez, al final ("Cerrar entrega",
 * S8), con la misma operación única de siempre. "No pude entregar" se confirma desde su única pantalla. Monta una
 * vez por parada: el estado arranca limpio.
 */
export function ReportarParada({ hojaDeRutaId, parada, numero, enviando, error, exigeFotoRemito, resultadoInicial = 'entregado', onCerrar, onConfirmar, onVolverMasTarde }: Props) {
  const c = useColors()
  // Tablet: los pasos van en una columna centrada, no se estiran a todo el ancho.
  const columna = useColumnaDeFormulario()
  const [resultado] = useState<Resultado>(resultadoInicial)
  const [paso, setPaso] = useState<Paso>('devolucion')
  const [f, setF] = useState<FormEntrega>(formVacio)
  const [hayDevolucion, setHayDevolucion] = useState<boolean | null>(null)
  /** Pantalla "Devolución enviada": después de marcar lo que devuelve y antes del cobro. */
  const [devEnviada, setDevEnviada] = useState(false)
  /** Hoja "¿Cerrás la entrega?": la entrega no se manda hasta el "Sí, cerrar". */
  const [confirmando, setConfirmando] = useState(false)
  /** Hoja "¿Cobraste de más?": el cobro pasa del doble de lo que hay que cobrar y se pide confirmar antes de seguir (F700). */
  const [confirmandoDeMas, setConfirmandoDeMas] = useState(false)
  const [motivo, setMotivo] = useState<string | null>(null)
  /** Lámina ChoferNoEntrega (C5): foto del lugar, opcional, ya subida. */
  const [lugarUrl, setLugarUrl] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState(0)
  /** "¿Sumar otro cobro?": la pregunta que sigue a "Continuar" en el cobro cuando ya se cargó algo. */
  const [preguntandoOtro, setPreguntandoOtro] = useState(false)
  /** Vino de "Sí": la pantalla de cobro abre directo en la elección del medio. */
  const [sumandoOtro, setSumandoOtro] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  // Con lo cargado a medio cerrar, salir avisa; mientras se envía la entrega ya no hay nada que perder.
  const { atras: salirPreguntando } = useCambiosSinGuardar({ f, hayDevolucion, motivo, lugarUrl }, { activo: !enviando, enVentana: true })
  const entregado = resultado === 'entregado'
  const medios = useMediosCobroChofer(entregado)
  // Quien ve la hoja ve las líneas de sus paradas: el chofer con solo viajes también devuelve.
  const renglones = useLineasParada(hojaDeRutaId, parada.id, entregado)

  const cambiar = (cambio: Partial<FormEntrega>) => setF((p) => ({ ...p, ...cambio }))
  // MR-05: the remito photo kept on the phone belongs to this sheet until the delivery is handed to the queue. Replaced
  // by another photo, or left behind when the sheet closes without confirming, it is deleted.
  const fotoLocal = useRef<string | null>(null)
  const ponerRemito = (remitoUrl: string | null, remitoLocal: string | null) => {
    if (fotoLocal.current && fotoLocal.current !== remitoLocal) void borrarFotoPendiente(fotoLocal.current)
    fotoLocal.current = remitoLocal
    cambiar({ remitoUrl, remitoLocal })
  }
  useEffect(() => () => {
    if (fotoLocal.current) void borrarFotoPendiente(fotoLocal.current)
  }, [])
  const alSubir = (s: boolean) => setSubiendo((n) => n + (s ? 1 : -1))
  const aCobrar = importeParada(parada)
  const disponibles = Object.fromEntries((renglones.data ?? []).map((r) => [r.ventaDetalleId ?? '', r.cantidadDisponible ?? 0]))
  // Con "No, todo bien" las cantidades que se hayan cargado antes no viajan (pero se conservan por si vuelve).
  const lineas = f.lineas
  // Sin dinero cobrado ("No paga") la firma (foto del remito firmado) es obligatoria para cerrar (S8).
  const sinCobro = sinCobroDeDinero(lineas)
  const remitoObligatorio = exigeFotoRemito || sinCobro
  const topesLinea = topesPorLinea(renglones.data)
  const form: FormEntrega = { ...f, lineas, devolucion: hayDevolucion ? f.devolucion : {}, devolucionPorLinea: hayDevolucion ? f.devolucionPorLinea : {} }

  const eligiendo = entregado && paso === 'devolucion' && hayDevolucion !== true
  const enviada = entregado && paso === 'devolucion' && hayDevolucion === true && devEnviada
  const pos = posicionDePaso(paso)
  const ctxCobro: ContextoCobro = {
    lineas,
    aCobrar: aCobrar.aCobrar ? aCobrar.valor : null, hayDevolucion: hayDevolucion === true, subiendo: subiendo > 0,
  }
  let razon: string | null
  if (!entregado) razon = razonPendiente({ entregado: false, motivo, subiendo: subiendo > 0 })
  else if (paso === 'devolucion') razon = razonDevolucionPaso(hayDevolucion, f.devolucion, disponibles, f.devolucionPorLinea, topesLinea)
  else if (paso === 'cobro') razon = razonCobro(ctxCobro)
  else razon = razonConfirmar({ exigeFotoRemito, sinCobro, remitoUrl: f.remitoUrl, remitoLocal: f.remitoLocal, subiendo: subiendo > 0 })
  const listo = razon === null
  const ultimo = !entregado || paso === 'confirmar'

  const atras = () => {
    if (!entregado) return salirPreguntando(onCerrar)
    if (paso === 'confirmar') return setPaso('cobro')
    if (paso === 'cobro' && preguntandoOtro) return setPreguntandoOtro(false)
    if (paso === 'cobro') {
      setDevEnviada(false)
      // Con "Sí, devuelve" se vuelve a los productos; con "No, todo bien", a la pregunta.
      if (hayDevolucion === false) setHayDevolucion(null)
      return setPaso('devolucion')
    }
    if (devEnviada) return setDevEnviada(false)
    if (hayDevolucion === true) return setHayDevolucion(null)
    return salirPreguntando(onCerrar)
  }
  const seguir = (deMasConfirmado = false) => {
    if (!listo) return
    setErrorForm(null)
    // Marcó una devolución: se le dice que quedó enviada y de ahí sigue con el cobro.
    if (paso === 'devolucion') return setDevEnviada(true)
    // Ya cargó un cobro: se pregunta si suma otro antes de pasar a cerrar.
    if (paso === 'cobro' && cobroMuyDeMas(ctxCobro) && !deMasConfirmado) return setConfirmandoDeMas(true)
    if (paso === 'cobro' && lineas.length > 0) return setPreguntandoOtro(true)
    setPaso('confirmar')
  }
  const elegirDevolucion = (hay: boolean) => {
    setHayDevolucion(hay)
    if (!hay) setPaso('cobro')
    setDevEnviada(false)
  }

  const sumarOtro = (si: boolean) => {
    setPreguntandoOtro(false)
    setSumandoOtro(si)
    if (!si) setPaso('confirmar')
  }

  const confirmar = () => {
    if (!listo || enviando) return
    setErrorForm(null)
    if (!entregado) {
      safeHaptics.notification('warning')
      onConfirmar({ entregado: false, motivoRechazo: motivo ?? undefined, observaciones: (motivo === 'Otro' ? f.observaciones.trim() : '') || undefined, evidenciaUrl: lugarUrl ?? undefined })
      return
    }
    const r = armarEntrega(form, { exigeFotoRemito: remitoObligatorio, disponibles, disponiblesPorLinea: topesLinea })
    if ('error' in r) {
      setConfirmando(false)
      setErrorForm(r.error)
      return
    }
    const fotoRemitoPendiente = f.remitoUrl ? undefined : f.remitoLocal ?? undefined
    // From here the queue owns the photo: it deletes it once the delivery is acknowledged.
    fotoLocal.current = null
    onConfirmar({ entregado: true, entrega: r.entrega, ...(fotoRemitoPendiente ? { fotoRemitoPendiente } : {}) })
  }

  // Un error del servidor se ve en la pantalla de confirmar, no detrás de la hoja.
  useEffect(() => {
    if (error) setConfirmando(false)
  }, [error])

  const cmp = comparacionDeCobro(ctxCobro)
  const aCobrarHoy = aCobrar.aCobrar ? aCobrar.valor : null
  const cobrado = totalRepartido(lineas)
  // "No pagó · $ X a su CC" (S8): la deuda anterior más esta factura. Con devolución la cuenta la hace el servidor.
  const deudaAnterior = parada.deudaAnterior != null && parada.deudaAnterior > 0 ? parada.deudaAnterior : 0
  const aSuCuenta = aCobrarHoy != null && !hayDevolucion ? redondear2(deudaAnterior + aCobrarHoy) : null
  // "Recibió Marta · cobrado $ 1.000,00.": solo lo que hay; sin nombre y sin cobro no se agrega nada.
  const partes = [f.receptor.trim() ? `Recibió ${f.receptor.trim()}` : null, cobrado > 0 ? `cobrado ${formatImporte(cobrado)}` : null].filter(Boolean).join(' · ')
  const resumenDeConfirmacion = partes ? ` ${partes.charAt(0).toUpperCase()}${partes.slice(1)}.` : ''

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={atras}>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar
          lineasMultiples
          title={entregado ? parada.direccion || parada.clienteNombre : 'No pude entregar'}
          subtitle={entregado
            ? `Paso ${pos.numero} de ${pos.total} · ${TITULO_PASO[paso]}${parada.direccion ? ` · ${parada.clienteNombre}` : ''}`
            : `Parada ${numero} · ${parada.direccion} · ${parada.clienteNombre}`}
          leading={{ kind: 'atras', onPress: atras }}
        />
        {entregado ? <PasosDeEntrega numero={pos.numero} total={pos.total} /> : null}
        {entregado && paso === 'cobro' && !preguntandoOtro && aCobrarHoy != null ? (
          <View style={columna ?? undefined}>
            <ContadorCobro cobrado={cobrado} falta={Math.max(0, redondear2(aCobrarHoy - cobrado))} />
          </View>
        ) : null}
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], ...columna }} keyboardShouldPersistTaps="handled">
          {!entregado ? (
            <>
              <View accessibilityLabel="Motivo" style={{ gap: space[3] }}>
                <Text accessibilityRole="header" style={{ ...typeScale.tituloGrande, color: c.text }}>¿Por qué no pudiste entregar?</Text>
                {MOTIVOS_NO_ENTREGA.map((m) => (
                  <OptionCard key={m} label={m} detail={DETALLE_MOTIVO_NO_ENTREGA[m]} selected={motivo === m} onPress={() => setMotivo(m)} />
                ))}
                {motivo === 'Cerrado o sin nadie' && onVolverMasTarde ? (
                  // Cerrado ahora puede abrir más tarde: se ofrece dejarla en la ruta antes de cerrarla por error.
                  <View accessibilityLabel="Volver más tarde" style={{ gap: space[2] }}>
                    <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>¿Pasás más tarde?</Text>
                    <Button variant="secundario" icon={Clock} label="Volver más tarde" onPress={onVolverMasTarde} />
                  </View>
                ) : null}
                <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>Ventas reprograma la entrega. Vos seguís con la próxima parada.</Text>
              </View>
              <FotoEntrega
                que="del lugar"
                titulo="Foto del lugar"
                guia="Encuadrá el frente del lugar, con la puerta y el número a la vista"
                lugar={parada.direccion}
                url={lugarUrl}
                onUrl={setLugarUrl}
                onSubiendo={alSubir}
              />
              {motivo === 'Otro' ? (
                <Field label="Observaciones" maxLength={LARGO_OBSERVACIONES} value={f.observaciones} onChangeText={(v) => cambiar({ observaciones: v })} placeholder="Algo que la oficina tenga que saber" />
              ) : null}
            </>
          ) : null}
          {eligiendo ? <EleccionDevolucion valor={hayDevolucion} onElegir={elegirDevolucion} /> : null}
          {enviada ? <DevolucionEnviada onSeguir={() => { setDevEnviada(false); setPaso('cobro') }} /> : null}
          {entregado && paso === 'devolucion' && hayDevolucion === true && !devEnviada ? (
            <DevolucionEnEntrega
              renglones={renglones.data}
              cargando={renglones.isLoading}
              conError={renglones.isError}
              sinSenal={enPausaSinDatos(renglones)}
              valores={f.devolucion}
              onCambio={(id, v) => cambiar({ devolucion: { ...f.devolucion, [id]: v } })}
              valoresPorLinea={f.devolucionPorLinea}
              onCambioPorLinea={(id, v) => cambiar({ devolucionPorLinea: { ...f.devolucionPorLinea, [id]: v } })}
              motivo={f.motivoDevolucion ?? null}
              onMotivo={(m) => cambiar({ motivoDevolucion: m })}
            />
          ) : null}
          {entregado && paso === 'cobro' && preguntandoOtro ? (
            <View accessibilityLabel="¿Sumar otro cobro?" style={{ gap: space[3] }}>
              <Text accessibilityRole="header" style={{ ...typeScale.tituloGrande, color: c.text }}>¿Sumar otro cobro?</Text>
              <OptionCard minHeight={132} icon={Plus} label="Sí" detail="Cargá otro pago" onPress={() => sumarOtro(true)} />
              <OptionCard minHeight={132} icon={Check} label="No" detail="Seguí a cerrar la entrega" onPress={() => sumarOtro(false)} />
            </View>
          ) : null}
          {entregado && paso === 'cobro' && !preguntandoOtro ? (
            <>
              <CobroEnEntrega
                elegirAlEntrar={sumandoOtro}
                medios={medios.data}
                mediosError={medios.isError}
                mediosSinSenal={enPausaSinDatos(medios)}
                mediosCargando={medios.isLoading}
                lineas={f.lineas}
                onLineas={(l) => cambiar({ lineas: l })}
                onSubiendo={alSubir}
                aCobrar={aCobrarHoy}
                codigoFactura={parada.codigoPedido}
                faltaACuenta={faltaACuenta(ctxCobro)}
                aviso={avisoDeCobro(ctxCobro)}
                deudaAnterior={parada.deudaAnterior}
                pagadoSinRendir={parada.pagadoAlChoferSinRendir}
                onNoPaga={() => {
                  setErrorForm(null)
                  setPaso('confirmar')
                }}
              />
              {cmp && hayDevolucion ? (
                <Notice tone="info">La devolución se descuenta de lo que hay que cobrar: el servidor hace la cuenta cuando la autoriza el depósito.</Notice>
              ) : null}
            </>
          ) : null}
          {entregado && paso === 'confirmar' ? (
            <>
              {sinCobro ? (
                <View accessibilityLabel="No pagó" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] }}>
                  <Text style={{ ...typeScale.seccion, color: c.text }}>No pagó</Text>
                  {aSuCuenta != null ? (
                    <Text style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.danger }}>{`${formatImporte(aSuCuenta)} a su CC`}</Text>
                  ) : null}
                </View>
              ) : null}
              <FirmarRemito
                obligatoria={remitoObligatorio}
                referencia={etiquetaNota(parada) ? `Remito ${etiquetaNota(parada)}` : undefined}
                lugar={parada.direccion}
                url={f.remitoUrl}
                onUrl={(url) => ponerRemito(url, null)}
                local={f.remitoLocal}
                onLocal={(nombre) => ponerRemito(null, nombre)}
                onSubiendo={alSubir}
              />
              <Field label="Quién recibió" value={f.receptor} onChangeText={(v) => cambiar({ receptor: v })} placeholder="Opcional: nombre de quien recibe" />
              <Field label="Observaciones" maxLength={LARGO_OBSERVACIONES} value={f.observaciones} onChangeText={(v) => cambiar({ observaciones: v })} placeholder="Algo que la oficina tenga que saber" />
              <ResumenEntrega
                d={{
                  receptor: f.receptor.trim(),
                  conFotoRemito: !!(f.remitoUrl || f.remitoLocal),
                  devueltos: filasDeDevolucion(renglones.data)
                    .map((fila) => fila.tipo === 'linea'
                      ? { nombre: fila.lineaNombre, cantidad: leerNumero(form.devolucionPorLinea?.[fila.productoPadreId] ?? '') ?? 0 }
                      : { nombre: fila.renglon.productoNombre ?? 'Producto', cantidad: leerNumero(form.devolucion[fila.renglon.ventaDetalleId ?? ''] ?? '') ?? 0 })
                    .filter((x) => x.cantidad > 0),
                  cobros: lineas.map((l) => ({ medio: l.medio?.nombre ?? '', monto: montoDeLinea(l) ?? 0, conFoto: !!l.fotoUrl })),
                }}
              />
            </>
          ) : null}
          {errorForm ? <Notice tone="peligro">{errorForm}</Notice> : null}
          {error && ultimo ? <Notice tone="peligro">{error}</Notice> : null}
        </ScrollView>
        {eligiendo || enviada || preguntandoOtro ? null : (
          <PieFijo>
            <View style={{ gap: space[2], ...columna }}>
              {razon ? <MotivoDeshabilitado>{razon}</MotivoDeshabilitado> : null}
              <Button
                size="xl"
                label={!entregado ? 'Avisar a Ventas' : ultimo ? 'Cerrar entrega' : 'Continuar'}
                disabled={!listo}
                loading={ultimo && enviando}
                onPress={!ultimo ? () => seguir() : entregado ? () => setConfirmando(true) : confirmar}
              />
            </View>
          </PieFijo>
        )}
      </View>
      <BottomSheet visible={confirmandoDeMas} onClose={() => setConfirmandoDeMas(false)} accessibilityLabel="Cobro de más">
        <Text style={{ ...typeScale.seccion, color: c.text }}>¿Cobraste de más?</Text>
        <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>{`Había que cobrar ${formatImporte(aCobrarHoy ?? 0)} y cargaste ${formatImporte(cobrado)}. Lo que sobra queda a favor del cliente en su cuenta.`}</Text>
        <Button label="Sí, es correcto" onPress={() => { setConfirmandoDeMas(false); seguir(true) }} />
        <Button label="Corregir el monto" variant="secundario" onPress={() => setConfirmandoDeMas(false)} />
      </BottomSheet>
      <BottomSheet visible={confirmando} onClose={() => setConfirmando(false)} accessibilityLabel="Cerrar la entrega">
        <Text style={{ ...typeScale.seccion, color: c.text }}>¿Cerrás la entrega?</Text>
        <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>{`Después no se puede deshacer.${resumenDeConfirmacion}`}</Text>
        <Button label="Sí, cerrar" loading={enviando} onPress={confirmar} />
        <Button label="Revisar" variant="secundario" onPress={() => setConfirmando(false)} />
      </BottomSheet>
    </Modal>
  )
}
