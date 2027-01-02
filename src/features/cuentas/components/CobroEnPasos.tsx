import React, { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { esqueletoDeFilas } from '@/core/ui/estados'
import { Esqueletos } from '@/core/ui/estados/Esqueletos'
import { ChevronRight, Plus, X } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { leerNumero, mostrarNumero } from '@/core/utils/numero'
import { AvisoPagadoAlChofer, Button, Field, FormContainer, Notice, PieFijo, TopBar, formatImporte } from '@/core/ui/fw'
import { usePermissions } from '@/core/auth/RequirePermission'
import { useSocio } from '@/libs/api-client/socios'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { mensajeDeConsulta } from '@/core/api/errores'
import { direccionDeEntrega, nombreDelCliente } from '@/core/utils/cliente'
import { useEstadoCuentaSocio } from '../api/queries'
import { useCuentasDeDestino, useDocumentosPendientes, useMediosDeCobro } from '../api/cobros'
import { useMediosOperables } from '../hooks/useMediosOperables'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import type { ResumenDeBorrador } from '@/core/borradores/salidaConTrabajo'
import { borrarBorrador, leerBorrador } from '@/core/borradores/almacen'
import { useBorradorLocal } from '@/core/borradores/useBorradorLocal'
import { AvisoDeBorrador } from '@/core/borradores/AvisoDeBorrador'
import {
  claveDelCobro, hayDatosEnCobro, olvidarUltimoCobro, pasoGuardadoDelCobro, recordarUltimoCobro, rutaDelCobro, ultimoCobroGuardado,
  type BorradorDeCobro, type Objetivo,
} from '../hooks/borradorDelCobro'
import { revalidarCobro } from '../hooks/revalidarCobro'
import { armarCobro, type FormCobro } from '../lib/cobro'
import {
  aplicarBorrador, borradorDe, errorDelBorrador, esPrimeraLinea, faltaParaLaMeta, formCobroVacio, hayCheque, lineasDelCobro, quitarLinea, totalDelCobro,
  type BorradorMedio,
} from '../lib/lineasCobro'
import { usePuedeCobrar } from '../lib/permiso'
import { sumarMontos } from '@/libs/reglas/dinero'
import { textosDe, type Contraparte } from '../lib/contraparte'
import { useUltimoLeido } from '@/core/hooks/useUltimoLeido'
import { useEnvioDelCobro } from '../hooks/useEnvioDelCobro'
import { CobroRegistradoPantalla } from './CobroRegistradoPantalla'
import { PagoRegistradoPantalla } from './PagoRegistradoPantalla'
import { ElegirProveedorPago } from './ElegirProveedorPago'
import { ElegirChip } from './ElegirChip'
import { ElegirClienteCobro } from './ElegirClienteCobro'
import { ElegirComprobantes } from './ElegirComprobantes'
import { MedioYMonto } from './MedioYMonto'
import { PasosCobro, type PasoCobro } from './PasosCobro'

export const SIN_MEDIOS = 'Agregá al menos un medio.'

const IMPUTACION = [{ id: 'automatica', label: 'Automática' }, { id: 'manual', label: 'Elegir comprobantes' }]

interface Props {
  /** El cliente ya elegido (lista de Cuentas, cuenta corriente, ficha, "Cobrar ahora", calendario): el paso 1 se salta. */
  socioId?: string
  /** Tesorería > "Cargar un cheque": el primer medio abre con Cheque elegido (una vez; se puede cambiar). */
  medioInicial?: 'cheque'
  /** A quién: un cliente (el cobro de siempre) o un proveedor (Tesorería > Pagos). Mismo POST, mismas reglas. */
  contraparte?: Contraparte
  onVolver: () => void
}

/**
 * Cobrar en cuatro pasos, como la venta nueva (maqueta "Cobros como venta"): Cliente, Qué se cobra, Medios y
 * Confirmar, más "Medio y monto" para cada medio y "Cobro registrado". Arma el mismo `FormCobro` del formulario de
 * siempre (`RegistrarCobro`, que sigue en la tablet) y lo manda con el mismo envío (`useEnvioDelCobro`): las reglas,
 * la clave de idempotencia y la API no cambian. La imputación y la cuenta (TST o Normal) las decide el servidor.
 * Con `contraparte="proveedor"` es el pago a un proveedor: se elige un proveedor, lo que se le debe sale de sus
 * comprobantes pendientes y el cheque es propio (`armarCobro`); el resto del flujo es el mismo.
 */
export function CobroEnPasos({ socioId: socioInicial, medioInicial, contraparte = 'cliente', onVolver }: Props) {
  // Sin cliente elegido, el cobro (o pago) que quedó a medias vuelve solo, en su paso (borrador local por usuario).
  const [previo] = useState(() => (socioInicial ? null : ultimoCobroGuardado(contraparte)))
  const [socioId, setSocioId] = useState<string | null>(socioInicial ?? previo?.socioId ?? null)
  // Cambiar de cliente es otro cobro: se monta de nuevo, con otra clave (como el panel de la tablet, `key={socio}`).
  const [paso, setPaso] = useState<PasoCobro>(() => (socioInicial ? pasoGuardadoDelCobro(contraparte, socioInicial) ?? 2 : previo?.paso ?? 1))
  const puedeCobrar = usePuedeCobrar()
  const t = textosDe(contraparte)
  // En el paso 1 (sin cliente de antemano) lo cargado de ese cliente ya quedó guardado al salir del paso 2: sigue siendo
  // trabajo a medias, y salir de acá pregunta igual que desde cualquier otro paso.
  const [datosGuardados, setDatosGuardados] = useState(!!previo)
  const enElPaso1 = paso === 1 || !socioId
  const elegir = (id: string | null) => { setSocioId(id); setDatosGuardados(!!id && !!leerBorrador(claveDelCobro(contraparte, id))) }
  const salidaDelPaso1 = useCambiosSinGuardar(null, {
    activo: enElPaso1, hayDatos: !!socioId && datosGuardados, ruta: rutaDelCobro(contraparte),
    borrador: {
      guardar: () => undefined,
      descartar: () => { if (socioId) borrarBorrador(claveDelCobro(contraparte, socioId)); olvidarUltimoCobro(contraparte); elegir(null) },
    },
  })
  // Descartar desde el aviso de salida: se suelta todo lo de esta operación, no solo el borrador, y se sale.
  const alDescartar = () => { setPaso(socioInicial ? 2 : 1); if (!socioInicial) elegir(null) }

  if (enElPaso1) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar title={t.titulo} leading={{ kind: 'atras', onPress: () => salidaDelPaso1.atras(onVolver) }} />
        <PasosCobro paso={1} nombres={t.pasos} />
        {contraparte === 'proveedor' ? (
          <ElegirProveedorPago seleccionadoId={socioId} onElegir={elegir} puedePagar={puedeCobrar} onContinuar={() => setPaso(2)} />
        ) : (
          <ElegirClienteCobro seleccionadoId={socioId} onElegir={elegir} puedeCobrar={puedeCobrar} onContinuar={() => setPaso(2)} />
        )}
      </View>
    )
  }
  return (
    <CobroDelCliente
      key={socioId}
      socioId={socioId}
      medioInicial={medioInicial}
      contraparte={contraparte}
      paso={paso}
      onPaso={setPaso}
      primero={!!socioInicial}
      alElegirOtro={(hayDatos) => { setDatosGuardados(hayDatos); setPaso(1) }}
      alDescartar={alDescartar}
      onSalir={onVolver}
    />
  )
}

interface PropsDelCliente {
  socioId: string
  medioInicial?: 'cheque'
  contraparte: Contraparte
  paso: PasoCobro
  onPaso: (p: PasoCobro) => void
  /** El paso 2 es el primero de la operación (el cliente vino elegido): atrás desde ahí sale. Si no, vuelve a elegir cliente. */
  primero: boolean
  /** Atrás desde el paso 2 sin cliente de antemano: vuelve al paso 1 (con o sin lo cargado guardado). */
  alElegirOtro: (hayDatos: boolean) => void
  /** La operación se descartó: el paso 1 vuelve a empezar vacío. */
  alDescartar: () => void
  onSalir: () => void
}

function CobroDelCliente({ socioId, medioInicial, contraparte, paso, onPaso, primero, alElegirOtro, alDescartar, onSalir }: PropsDelCliente) {
  const c = useColors()
  const t = textosDe(contraparte)
  const aProveedor = contraparte === 'proveedor'
  const socio = useSocio(socioId)
  const estado = useEstadoCuentaSocio(socioId, !aProveedor && !!socio.data?.puedeVerCuentaCorriente)
  // Lo que se le debe al proveedor: la suma de sus comprobantes pendientes (los mismos de la imputación manual).
  const pendientes = useDocumentosPendientes(socioId, aProveedor)
  const medios = useMediosDeCobro()
  // Lo que quedó a medias de este cliente (o proveedor), si no venció: el formulario arranca ahí, no vacío.
  const clave = claveDelCobro(contraparte, socioId)
  const [previo] = useState(() => leerBorrador<BorradorDeCobro>(clave)?.valor ?? null)
  const [f, setF] = useState<FormCobro>(() => previo?.f ?? formCobroVacio())
  // Objetivo del cobro: solo una guía visual de cuánto falta; no entra al payload (ni a la clave de idempotencia).
  const [objetivo, setObjetivo] = useState<Objetivo | null>(previo?.objetivo ?? null)
  // "Medio y monto" abierto: la línea que se edita (null = una nueva) y su borrador.
  // `vez` distingue cada apertura: lo que llega tarde (una foto que termina de subir) no reabre uno cerrado.
  const [editor, setEditor] = useState<{ indice: number | null; borrador: BorradorMedio; vez: number } | null>(null)
  const aperturas = useRef(0)
  const [subiendo, setSubiendo] = useState(false)
  const medioInicialAplicado = useRef(false)
  // Solo los medios que este usuario puede completar (auditoría 11): quien opera su depósito no ve banco, tarjeta ni cheque.
  const { operables } = useMediosOperables(medios.data, contraparte, editor?.borrador.medioPagoId)
  const { registrar, cajaDelCobro, sinCajaUtil, aviso, cobro, enviar, reiniciar } = useEnvioDelCobro(socioId, f, !!editor?.borrador.requiereCaja, contraparte)
  // Ya registrado, el comprobante sigue a la vista aunque el servidor deje de mostrar el cliente.
  const cliente = useUltimoLeido(socio.data, !!cobro)
  const { hasCapability, canDo } = usePermissions()
  const cuentasDestino = useCuentasDeDestino(canDo('MOD_PAGOS', 'create'))
  // Borrador local: se guarda mientras se carga (y al salir) y se borra al registrar o descartar.
  const hayDatos = hayDatosEnCobro(f, objetivo)
  const borradorLocal = useBorradorLocal<BorradorDeCobro>(clave, { f, objetivo, paso }, hayDatos, { activo: !cobro })
  const [cambiosAlRetomar, setCambiosAlRetomar] = useState<string[]>([])
  const olvidar = () => { borradorLocal.borrar(); olvidarUltimoCobro(contraparte) }
  const descartar = () => { olvidar(); setCambiosAlRetomar([]); reiniciar(); setF(formCobroVacio()); setObjetivo(null); onPaso(2) }
  useEffect(() => { if (hayDatos && !cobro) recordarUltimoCobro(contraparte, socioId) }, [hayDatos, cobro, contraparte, socioId])
  useEffect(() => { if (cobro) olvidar() }, [cobro]) // eslint-disable-line react-hooks/exhaustive-deps
  // Plata: lo retomado se revisa contra lo de hoy (medios que ya no se operan, cuenta que ya no está) y se cuenta qué se sacó.
  const revisado = useRef(false)
  const listoParaRevisar = !!previo && !revisado.current && !!medios.data && !medios.isFetching && !cuentasDestino.isLoading
  useEffect(() => {
    if (!listoParaRevisar) return
    revisado.current = true
    const r = revalidarCobro(f, { medios: new Set(operables.flatMap(m => (m.id ? [m.id] : []))), cuentas: cuentasDestino.data ? new Set(cuentasDestino.data.map(k => k.id)) : undefined })
    setCambiosAlRetomar(r.cambios)
    if (r.cambios.length > 0 || r.f.depositoId !== f.depositoId) setF(r.f)
    if (r.cambios.length > 0 && paso > 3) onPaso(3)
  }, [listoParaRevisar]) // eslint-disable-line react-hooks/exhaustive-deps
  // Con algo cargado, irse pregunta siempre «¿Querés guardar antes de salir?» (flecha, atrás de Android, menú o barra); registrado, no hay nada que perder.
  // Una sola regla para la flecha y el atrás de Android: en un paso posterior al primero va un paso atrás, sin preguntar;
  // en el primero (el 2 con cliente de antemano, el 1 si no) pregunta si hay algo cargado y, si no, sale.
  const atrasDeUnPaso = (): boolean => {
    if (editor) { setEditor(null); return true }
    if (paso > 2) { onPaso((paso - 1) as PasoCobro); return true }
    if (!primero) { alElegirOtro(hayDatos); return true }
    return false
  }
  const descartarYSalir = () => { olvidar(); setCambiosAlRetomar([]); reiniciar(); setF(formCobroVacio()); setObjetivo(null); alDescartar() }
  // Lo que muestra el aviso de salida: el cliente (por su dirección) o el proveedor, los medios cargados y lo que se cobra o paga.
  const resumenDelCobro = (): ResumenDeBorrador => {
    const quien = socio.data
    const medios = lineasDelCobro(f).map(l => nombreMedio(l.medioPagoId)).filter(Boolean).join(' + ')
    return {
      etiqueta: aProveedor ? 'Pago a proveedor' : 'Cobro',
      principal: quien ? (aProveedor ? quien.razonSocial : direccionDeEntrega(quien)) : undefined,
      detalle: medios || undefined,
      monto: totalDelCobro(f) > 0 ? totalDelCobro(f) : undefined,
      retomaEn: aProveedor ? 'Pagos' : 'Cuentas',
    }
  }
  const salida = useCambiosSinGuardar(f, { activo: !cobro, hayDatos, ruta: rutaDelCobro(contraparte), borrador: { guardar: borradorLocal.guardarAhora, descartar: descartarYSalir, resumen: resumenDelCobro }, atrasInterno: atrasDeUnPaso })
  const onVolver = () => salida.atras(onSalir)
  // POST Media/upload-cheque: quien cobra (MOD_PAGOS:Create) o quien gestiona cheques (MediaController).
  const subeFotoCheque = canDo('MOD_PAGOS', 'create') || hasCapability('CAP_GESTIONAR_CHEQUES')

  if (!cliente && socio.isLoading) return <View style={{ padding: space[4] }}><Esqueletos bloques={esqueletoDeFilas(3, 96)} /></View>
  if (!cliente) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar title={t.titulo} leading={{ kind: 'atras', onPress: onVolver }} />
        <View style={{ padding: space[4] }}><Notice tone="peligro">{mensajeDeConsulta(socio, t.errorAlAbrir)}</Notice></View>
      </View>
    )
  }
  const nombreMedio = (id: string | null) => medios.data?.find(m => m.id === id)?.nombre ?? ''
  const lineas = lineasDelCobro(f)
  const total = totalDelCobro(f)
  const otros = sumarMontos(f.otrosMedios.map(o => Math.max(leerNumero(o.monto) ?? 0, 0)))
  const deudaVencida = aProveedor ? 0 : estado.data?.deudaVencida ?? 0
  const saldoActual = aProveedor ? sumarMontos((pendientes.data ?? []).map(d => Math.max(d.saldoPendiente, 0))) : estado.data?.saldoActual ?? 0
  const meta = objetivo === 'vencido' ? deudaVencida : objetivo === 'saldo' ? saldoActual : 0
  const falta = faltaParaLaMeta(meta, total)
  const ocupado = registrar.isPending || subiendo
  // El efectivo entra a la caja del depósito de la sesión (como la web): su nombre va en el detalle de la línea.
  const nombreCaja = cajaDelCobro.nombre

  if (cobro && aProveedor) {
    return (
      <PagoRegistradoPantalla
        proveedor={cliente.razonSocial}
        pago={cobro}
        lineas={lineas.flatMap(l => {
          const m = leerNumero(l.monto)
          return m ? [{ medio: nombreMedio(l.medioPagoId), monto: m }] : []
        })}
        total={total}
        onVolver={onSalir}
        onOtro={() => { reiniciar(); setF(formCobroVacio()); setObjetivo(null); onPaso(2) }}
      />
    )
  }
  if (cobro) {
    return (
      <CobroRegistradoPantalla
        cliente={cliente}
        cobro={cobro}
        monto={total}
        medio={lineas.map(l => nombreMedio(l.medioPagoId)).filter(Boolean).join(' + ')}
        lineas={lineas.flatMap(l => {
          const m = leerNumero(l.monto)
          return m ? [{ medio: nombreMedio(l.medioPagoId), monto: m }] : []
        })}
        imputacionManual={!!f.imputaciones}
        onVolver={onSalir}
        onOtro={() => { reiniciar(); setF(formCobroVacio()); setObjetivo(null); onPaso(2) }}
      />
    )
  }

  // ── "Medio y monto" ──
  const abrirMedio = (indice: number | null) => {
    let b = borradorDe(f, indice)
    if (indice === null) {
      // El objetivo precarga el monto (lo que falta para cubrirlo), como el formulario precarga el del primer medio.
      if (falta > 0) b = { ...b, monto: mostrarNumero(falta) }
      const cheque = medioInicial === 'cheque' && !medioInicialAplicado.current && esPrimeraLinea(f, null) ? operables.find(m => m.activo && m.id && m.esCheque) : undefined
      if (cheque) {
        medioInicialAplicado.current = true
        b = { ...b, medioPagoId: cheque.id!, esCheque: true, requiereCaja: !!cheque.requiereCaja }
      }
    }
    aperturas.current += 1
    setEditor({ indice, borrador: b, vez: aperturas.current })
  }
  if (editor) {
    const { indice, borrador, vez } = editor
    const conCajas = borrador.requiereCaja
    const motivoCaja = !conCajas ? null
      : !cajaDelCobro.caja.isSuccess || cajaDelCobro.caja.error || !cajaDelCobro.caja.data?.abierta ? 'Sin una caja abierta no se cobra en efectivo.' : null
    const motivo = errorDelBorrador(f, indice, borrador) ?? motivoCaja ?? (subiendo ? 'Esperá a que termine de subir la foto.' : null)
    return (
      <MedioYMonto
        medios={operables}
        cargandoMedios={medios.isLoading}
        errorMedios={medios.error || (!medios.data && medios.fetchStatus === 'paused') ? mensajeDeConsulta(medios, 'No se pudieron cargar los medios de pago.') : null}
        borrador={borrador}
        onCambio={b => setEditor(e => (e?.vez === vez ? { ...e, borrador: b } : e))}
        primera={esPrimeraLinea(f, indice)}
        contraparte={contraparte}
        caja={cajaDelCobro}
        subeFotoCheque={subeFotoCheque}
        onSubiendo={setSubiendo}
        motivo={motivo}
        editando={indice !== null}
        onGuardar={() => { if (!motivo) { setF(p => aplicarBorrador(p, indice, borrador)); setEditor(null) } }}
        onQuitar={() => { if (indice !== null) setF(p => quitarLinea(p, indice)); setEditor(null) }}
        onVolver={() => setEditor(null)}
      />
    )
  }

  const fijarObjetivo = (o: Objetivo | null) => {
    setObjetivo(o)
    if (!o || !f.medioPagoId) return
    // Con el primer medio ya cargado, el objetivo le pone el monto (la meta menos lo que llevan los otros), como siempre.
    const m = o === 'vencido' ? deudaVencida : saldoActual
    setF(p => ({ ...p, monto: mostrarNumero(Math.max(m - otros, 0)) }))
  }

  const secundario = { ...typeScale.secundario, color: c.textSecondary }
  const tarjeta = { gap: space[2], backgroundColor: c.surface, borderRadius: radii.tarjetaGrande, padding: space[5] }
  const tarjetaDeSaldo = { ...tarjeta, borderWidth: 1, borderColor: c.border }
  const montoAccesible = (label: string, n: number, destacado = false, tinta?: string) => (
    <View accessible accessibilityLabel={`${label}: ${formatImporte(n)}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[3] }}>
      <Text style={destacado ? { ...typeScale.cuerpoDestacado, color: tinta ?? c.text } : { ...secundario, color: tinta ?? secundario.color }}>{label}</Text>
      <Text style={[destacado ? typeScale.cuerpoDestacado : typeScale.cuerpo, importe, { color: tinta ?? c.text }]}>{formatImporte(n)}</Text>
    </View>
  )
  const pie = (arriba: string, abajo: string, importeDelPie: number, boton: React.ReactNode, aclaracion?: React.ReactNode) => (
    <PieFijo>
      {aclaracion}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
        <View style={{ flex: 1 }}>
          {arriba ? <Text style={secundario}>{arriba}</Text> : null}
          <Text style={secundario}>{abajo}</Text>
        </View>
        <Text style={[typeScale.titulo, importe, { color: c.text }]}>{formatImporte(importeDelPie)}</Text>
      </View>
      {boton}
    </PieFijo>
  )
  const comprobantes = f.imputaciones ? Object.values(f.imputaciones) : []
  const imputado = sumarMontos(comprobantes.map(t => Math.max(leerNumero(t) ?? 0, 0)))
  const textoImputado = f.imputaciones
    ? `${comprobantes.length} ${comprobantes.length === 1 ? 'comprobante' : 'comprobantes'} · imputado ${formatImporte(imputado)}`
    : ''

  let cuerpo: React.ReactNode
  let pieDelPaso: React.ReactNode
  if (paso === 2) {
    const opcionesObjetivo = [
      ...(deudaVencida > 0 ? [{ id: 'vencido', label: 'Todo lo vencido' }] : []),
      ...(saldoActual > 0 ? [{ id: 'saldo', label: aProveedor ? 'Todo lo que le debés' : 'Saldo total' }] : []),
    ]
    cuerpo = (
      <>
        {estado.data ? (
          <View testID="tarjeta-deuda" style={tarjetaDeSaldo}>
            {montoAccesible('Vencido', deudaVencida, true, deudaVencida > 0 ? c.danger : undefined)}
            {montoAccesible(t.saldo, saldoActual)}
          </View>
        ) : null}
        {!aProveedor && estado.data ? <AvisoPagadoAlChofer monto={estado.data.pagadoAlChoferSinRendir} testID="aviso-pagado-al-chofer" /> : null}
        {aProveedor && pendientes.data ? <View style={tarjetaDeSaldo}>{montoAccesible(t.saldo, saldoActual, true)}</View> : null}
        {opcionesObjetivo.length > 0 ? (
          <View style={tarjeta}>
            <ElegirChip
              titulo={t.verbo}
              tituloVisible
              opciones={[...opcionesObjetivo, { id: 'otro', label: 'Otro monto' }]}
              valor={objetivo ?? 'otro'}
              onCambio={id => fijarObjetivo(id === 'otro' ? null : (id as Objetivo))}
            />
          </View>
        ) : null}
        <View style={tarjeta}>
          <ElegirChip
            titulo="Se aplica a"
            tituloVisible
            opciones={IMPUTACION}
            valor={f.imputaciones ? 'manual' : 'automatica'}
            onCambio={id => setF(p => ({ ...p, imputaciones: id === 'manual' ? (p.imputaciones ?? {}) : null }))}
          />
        </View>
        {f.imputaciones ? (
          <ElegirComprobantes socioId={socioId} valor={f.imputaciones} onCambio={v => setF(p => ({ ...p, imputaciones: v }))} sinPendientes={t.sinComprobantes} />
        ) : (
          <Notice tone="info">{t.avisoImputacion}</Notice>
        )}
      </>
    )
    pieDelPaso = pie(textoImputado, t.verbo, total > 0 ? total : meta, <Button label="Continuar a medios" iconoFinal={ChevronRight} onPress={() => onPaso(3)} />)
  } else if (paso === 3) {
    const r = armarCobro(socioId, f, undefined, contraparte)
    const error = lineas.length === 0 ? SIN_MEDIOS : 'error' in r ? r.error : null
    const conCheque = hayCheque(f)
    cuerpo = (
      <>
        {t.comoPaga ? <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>{t.comoPaga}</Text> : null}
        {lineas.map(l => {
          const nombre = nombreMedio(l.medioPagoId)
          const monto = leerNumero(l.monto) ?? 0
          const detalle = l.requiereCaja ? nombreCaja
            : l.indice === 0 && f.esCheque ? [f.cheque.numero && `N.º ${f.cheque.numero}`, f.cheque.banco].filter(Boolean).join(' · ')
              : l.indice === 0 && f.comprobanteUrl ? 'Foto del comprobante cargada' : null
          return (
            <View key={l.indice} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], borderRadius: radii.fila, backgroundColor: c.surface }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Editar ${nombre}, ${formatImporte(monto)}`}
                onPress={() => abrirMedio(l.indice)}
                android_ripple={{ color: c.border }}
                style={{ flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingLeft: space[4], paddingVertical: space[3] }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{nombre}</Text>
                  {detalle ? <Text style={secundario}>{detalle}</Text> : null}
                </View>
                <Text style={[typeScale.cuerpoDestacado, importe, { color: c.text }]}>{formatImporte(monto)}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Quitar ${nombre}`}
                disabled={ocupado}
                onPress={() => setF(p => quitarLinea(p, l.indice))}
                android_ripple={{ color: c.border, borderless: true }}
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: space[2] }}
              >
                <X size={20} color={c.textSecondary} />
              </Pressable>
            </View>
          )
        })}
        {conCheque ? <Notice tone="info">{t.chequeVaSolo}</Notice> : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={lineas.length ? 'Agregar otro medio' : 'Agregar un medio'}
            onPress={() => abrirMedio(null)}
            android_ripple={{ color: c.border }}
            style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], borderRadius: radii.fila, backgroundColor: c.surface }}
          >
            <Plus size={20} color={c.brandInk} />
            <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>{lineas.length ? 'Agregar otro medio' : 'Agregar un medio'}</Text>
          </Pressable>
        )}
        <View style={tarjeta}>
          {montoAccesible(t.verbo, total)}
          {objetivo && meta > 0 ? montoAccesible('Cubierto', Math.min(total, meta), true) : null}
          {objetivo && meta > 0 ? montoAccesible('Falta', falta) : null}
        </View>
        {lineas.length > 0 && error ? <Notice tone="peligro">{error}</Notice> : null}
      </>
    )
    pieDelPaso = pie(
      `${lineas.length} ${lineas.length === 1 ? 'medio' : 'medios'}`,
      objetivo && meta > 0 ? (falta > 0 ? `Falta ${formatImporte(falta)}` : 'Cubierto') : t.verbo,
      total,
      <Button label="Continuar a confirmar" iconoFinal={ChevronRight} disabled={!!error} onPress={() => onPaso(4)} />,
    )
  } else {
    cuerpo = (
      <>
        <Field label="Referencia (opcional)" maxLength={500} value={f.referencia} onChangeText={v => setF(p => ({ ...p, referencia: v }))} help="Por ejemplo, el N.º de operación" />
        <View style={tarjeta}>
          <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>Resumen</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[3] }}>
            <Text style={secundario}>{t.quien}</Text>
            <Text style={{ ...typeScale.cuerpo, color: c.text, flexShrink: 1, textAlign: 'right' }}>{aProveedor ? cliente.razonSocial : nombreDelCliente(cliente)}</Text>
          </View>
          {lineas.map(l => (
            <React.Fragment key={l.indice}>
              {montoAccesible([nombreMedio(l.medioPagoId), l.requiereCaja ? nombreCaja : null].filter(Boolean).join(' · '), leerNumero(l.monto) ?? 0)}
            </React.Fragment>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[3] }}>
            <Text style={secundario}>Se aplica a</Text>
            <Text style={{ ...typeScale.cuerpo, color: c.text }}>{f.imputaciones ? textoImputado : 'Automática'}</Text>
          </View>
          {montoAccesible('Total', total, true)}
        </View>
        {f.imputaciones ? null : <Notice tone="info">{t.avisoImputacion}</Notice>}
        {aviso ? <Notice tone="advertencia">{aviso}</Notice> : null}
        {registrar.error ? <Notice tone="peligro">{mensajeDelServidor(registrar.error, t.errorAlRegistrar)}</Notice> : null}
      </>
    )
    pieDelPaso = (
      <PieFijo>
        <Text style={secundario}>{t.quedaRegistrado}</Text>
        <Button size="lg"
          label={t.registrar(total)}
          loading={registrar.isPending}
          disabled={ocupado || sinCajaUtil}
          onPress={() => enviar(subiendo)}
        />
      </PieFijo>
    )
  }

  const atras = () => { if (!atrasDeUnPaso()) onVolver() }
  return (
    <View style={{ flex: 1 }}>
      <TopBar
        lineasMultiples
        title={aProveedor ? cliente.razonSocial : direccionDeEntrega(cliente)}
        subtitle={aProveedor ? t.titulo : paso === 2 && estado.data ? `${nombreDelCliente(cliente)} · Saldo ${formatImporte(saldoActual)}` : nombreDelCliente(cliente)}
        leading={{ kind: 'atras', onPress: atras }}
      />
      <PasosCobro paso={paso} nombres={t.pasos} />
      <ScrollView contentContainerStyle={{ padding: space[4] }} keyboardShouldPersistTaps="handled">
        <FormContainer style={{ gap: space[4] }}>
          {borradorLocal.retomado ? <AvisoDeBorrador que={aProveedor ? 'el pago' : 'el cobro'} cambios={cambiosAlRetomar} onDescartar={descartar} /> : null}
          {cuerpo}
        </FormContainer>
      </ScrollView>
      {pieDelPaso}
    </View>
  )
}
