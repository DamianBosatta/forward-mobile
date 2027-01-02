import React, { useMemo, useState } from 'react'
import { ScrollView, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { useRouter } from 'expo-router'
import { Banknote, FileText, HandCoins } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { FiltroChip } from '@/core/ui/fw/FiltroChip'
import { conservaLoGuardado, guardadoMasViejo, mensajeDeConsulta } from '@/core/api/errores'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { AvisoPagadoAlChofer, Button, FormContainer, Notice, Segmented, TopBar, TotalsRow, formatImporte, useInsetInferior } from '@/core/ui/fw'
import { MOTIVO_SIN_PERMISO_DE_COBRO, MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { useResponsive } from '@/libs/useResponsive'
import { useSocio } from '@/libs/api-client/socios'
import { usePuedeCobrar } from '../lib/permiso'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { formatToLocalTime } from '@/core/utils/fecha'
import { direccionDeEntrega, nombreDelCliente } from '@/core/utils/cliente'
import { AVISO_DEUDA_VENCIDA, CreditoDelCliente } from '@/features/clientes/components/CreditoDelCliente'
import { HeroSaldo, SaldosPorCuenta } from '@/features/clientes/components/SaldoDelCliente'
import { Esqueletos, FILAS_CARGANDO } from '@/core/ui/estados/Esqueletos'
import { saldoEnPalabras } from '@/features/socios/lib/saldo'
import { heroDeProveedor } from '@/features/proveedores/components/CuentaDelProveedor'
import { useEstadoCuentaSocio } from '../api/queries'
import { HojaEstadoDeCuenta } from '@/features/deudores/components/HojaEstadoDeCuenta'
import { usePuedeExportarEstadoDeCuenta } from '@/features/deudores/lib/permiso'
import { useMovimientosDeCliente } from '../hooks/useMovimientosDeCliente'
import { PERIODOS_DE_CUENTA, rangoDelPeriodo, type PeriodoDeCuenta } from '../lib/periodo'
import { NOMBRE_CUENTA, descripcionDe, textoImputacion, textoVencimiento, type FiltroCuenta, type MovimientoConCuenta } from '../lib/movimientos'

/** Cuánto antes del final de la lista se pide la página siguiente. */
const DISTANCIA_PARA_CARGAR_MAS = 400

export const AVISO_CADA_COBRO =
  'Cada cobro queda en la cuenta de la deuda más vieja, salvo que elijas a qué comprobantes imputarlo. En cada movimiento ves en qué cuenta quedó.'

const FILTROS = [
  { value: 'ambas' as const, label: 'Las dos' },
  { value: 'Tst' as const, label: 'TST' },
  { value: 'Normal' as const, label: 'Normal' },
]

function Tarjeta({ titulo, children }: { titulo?: string; children: React.ReactNode }) {
  const c = useColors()
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radii.tarjetaGrande, padding: space[5], gap: space[3] }}>
      {titulo ? <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>{titulo}</Text> : null}
      {children}
    </View>
  )
}

/** Los datos de un movimiento en una sola línea ("Cuenta TST · Efectivo · Imputado a A00401"), cada parte con su texto. */
function LineaDeDetalle({ partes }: { partes: string[] }) {
  const c = useColors()
  return (
    <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
      {partes.map((p, i) => (
        <React.Fragment key={i}>
          {i > 0 ? ' · ' : null}
          <Text>{p}</Text>
        </React.Fragment>
      ))}
    </Text>
  )
}

/**
 * Un movimiento como una línea del carrito de la venta (propuesta "Clientes como venta", frame 13). Teléfono: fecha en
 * pastilla e importe, el concepto a todo el ancho, y el detalle con el saldo (cada importe en color de texto, con su palabra).
 */
function Movimiento({ m, tabla, esProveedor }: { m: MovimientoConCuenta; tabla?: boolean; esProveedor: boolean }) {
  const c = useColors()
  const fecha = formatToLocalTime(m.fecha, 'EEE d MMM')
  const esDebe = m.debe > 0
  // Con palabra y no con signo: un cobro con "−" en verde se lee como pérdida (MP-4).
  const monto = esDebe ? `Deuda ${formatImporte(m.debe)}` : `${esProveedor ? 'Pago' : 'Cobro'} ${formatImporte(m.haber)}`
  const saldo = `Saldo después ${formatImporte(m.saldoHistorico)}`
  const detalle = m.medioPagoNombre?.trim()
  const descripcion = descripcionDe(m)
  const vence = textoVencimiento(m.vencimiento)
  const imputado = textoImputacion(m.imputadoA)
  const partes = [NOMBRE_CUENTA[m.cuenta], detalle, tabla ? null : vence, imputado].filter((p): p is string => Boolean(p))
  const accessibilityLabel = [fecha, NOMBRE_CUENTA[m.cuenta], descripcion, detalle, vence, imputado, monto, saldo].filter(Boolean).join(', ')
  const caja = { gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4], backgroundColor: c.surface, borderRadius: radii.fila }
  // El signo dice si es cobro o deuda; el importe va en color de texto.
  const textoMonto = <Text style={[typeScale.cuerpoDestacado, importe, { color: c.text }]}>{monto}</Text>
  const textoSaldo = <Text style={[typeScale.secundario, importe, { color: c.textSecondary }]}>{saldo}</Text>
  const textoDescripcion = <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{descripcion}</Text>

  // Teléfono: el texto va en renglones propios. Al lado de los importes le quedaba una columna finita y la caja crecía hacia abajo.
  if (!tabla) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} style={{ ...caja, gap: space[1] }}>
        <View testID="encabezado-movimiento" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[3], rowGap: 2 }}>
          <View testID="fecha-movimiento" style={{ backgroundColor: c.surface2, borderRadius: radii.pastilla, paddingVertical: 2, paddingHorizontal: space[2] }}>
            <Text style={[typeScale.etiqueta, importe, { color: c.text }]}>{formatToLocalTime(m.fecha, 'dd/MM')}</Text>
          </View>
          {textoMonto}
        </View>
        <View testID="descripcion-movimiento">{textoDescripcion}</View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space[3], rowGap: 2 }}>
          <LineaDeDetalle partes={partes} />
          {textoSaldo}
        </View>
      </View>
    )
  }
  // Tablet (TabCuentas): tabla Fecha / Movimiento / Vence / Importe.
  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={{ ...caja, flexDirection: 'row', alignItems: 'flex-start' }}>
      <Text style={{ ...typeScale.secundario, color: c.textSecondary, width: 96 }}>{fecha}</Text>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {textoDescripcion}
        <LineaDeDetalle partes={partes} />
      </View>
      <Text style={{ ...typeScale.secundario, color: c.textSecondary, width: 120 }}>{vence ?? '—'}</Text>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        {textoMonto}
        {textoSaldo}
      </View>
    </View>
  )
}

/**
 * Cuenta corriente de un socio. El lado sale del tipo que informa el servidor: de un proveedor se dice lo que se le
 * debe, se paga en vez de cobrar y no hay crédito. Lo de abajo describe el lado del cliente (láminas CuentaCorriente y TabCuentaCorriente): saldo con el
 * desglose TST / Normal que da el servidor y los movimientos de las dos cuentas. Qué se puede ver
 * lo decide el servidor (`puedeVerCuentaCorriente` y los permisos de cada endpoint). Con `onRegistrarCobro` (tablet)
 * el cobro se abre en el panel y no en otra pantalla.
 */
export function CuentaCorrienteCliente({ socioId, onRegistrarCobro, conBarra = false }: { socioId: string; onRegistrarCobro?: () => void; conBarra?: boolean }) {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const router = useRouter()
  const puedeCobrar = usePuedeCobrar()
  const puedeExportar = usePuedeExportarEstadoDeCuenta()
  const [compartiendo, setCompartiendo] = useState(false)
  const { isTabletLandscape } = useResponsive()
  const [filtro, setFiltro] = useState<FiltroCuenta>('ambas')
  // Período elegido (null = todo el historial). El rango se fija al elegirlo: no se mueve con el reloj mientras se mira.
  const [periodo, setPeriodo] = useState<PeriodoDeCuenta | null>(null)
  const rango = useMemo(() => (periodo ? rangoDelPeriodo(periodo, Date.now()) : undefined), [periodo])
  const socio = useSocio(socioId)
  const verCuenta = !!socio.data?.puedeVerCuentaCorriente
  const estado = useEstadoCuentaSocio(socioId, verCuenta)
  const movs = useMovimientosDeCliente(socioId, verCuenta ? socio.data ?? {} : {}, filtro, verCuenta, rango)

  // Con el servidor nuevo la lista se completa sola al llegar cerca del final.
  const alDesplazar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!movs.conServidorNuevo || !movs.hayMas) return
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - DISTANCIA_PARA_CARGAR_MAS) movs.cargarMas()
  }

  const barraSimple = conBarra ? <TopBar title="Cuenta corriente" leading={{ kind: 'atras', onPress: () => router.back() }} /> : null
  if (socio.isLoading) {
    return (
      <View style={{ flex: 1 }}>
        {barraSimple}
        <View style={{ padding: space[4] }}>
          <Esqueletos bloques={FILAS_CARGANDO} />
        </View>
      </View>
    )
  }
  if ((socio.error && !conservaLoGuardado(socio.error, !!socio.data)) || !socio.data) {
    return (
      <View style={{ flex: 1 }}>
        {barraSimple}
        <View style={{ padding: space[4] }}>
          <Notice tone="peligro">{mensajeDeConsulta(socio, 'No se pudo abrir la cuenta.')}</Notice>
        </View>
      </View>
    )
  }
  const cliente = socio.data
  // Mientras no se sabe el tipo (cargando o sin respuesta) la pantalla se queda del lado del cliente.
  const esProveedor = cliente.tipo === 'Proveedor'
  const nombre = nombreDelCliente(cliente)
  const e = estado.data
  // Misma condición que `CreditoDelCliente`: lo vencido solo se dice si el servidor lo informa con importe.
  // Una sola marca para toda la pantalla, con la hora de lo más viejo que se está mostrando.
  const guardados = [guardadoMasViejo(socio, estado), movs.guardadoA].filter((t): t is number => t != null)
  const vencida = e?.tieneDeudaVencida === true && typeof e.deudaVencida === 'number'

  // La pantalla de cobro pide los medios y las cajas abiertas: MOD_PAGOS:Read además de Create. Como en la web, el
  // botón no desaparece: sin permiso se ve deshabilitado y dice por qué.
  const registrarCobro = esProveedor ? (
    // Atajo a la pantalla de pagar, con la regla del "Debo" de Cuentas: sin permiso no se ofrece.
    puedeCobrar ? <Button label="Pagar" icon={Banknote} onPress={() => router.push({ pathname: '/(tabs)/tesoreria/pagos/pagar', params: { socioId } })} /> : null
  ) : (
    <View style={{ gap: space[2] }}>
      <Button
        label="Cobrar"
        icon={HandCoins}
        disabled={!puedeCobrar}
        onPress={() => (onRegistrarCobro ? onRegistrarCobro() : router.push({ pathname: '/(tabs)/cuentas/cobro', params: { socioId } }))}
      />
      {!puedeCobrar ? <MotivoDeshabilitado>{MOTIVO_SIN_PERMISO_DE_COBRO}</MotivoDeshabilitado> : null}
    </View>
  )

  return (
    <View style={{ flex: 1 }}>
    {conBarra ? <TopBar lineasMultiples title={esProveedor ? cliente.razonSocial : direccionDeEntrega(cliente)} subtitle={nombre && !esProveedor ? `Cuenta corriente · ${nombre}` : 'Cuenta corriente'} leading={{ kind: 'atras', onPress: () => router.back() }} /> : null}
    <ScrollView testID="cuenta-corriente-scroll" onScroll={alDesplazar} scrollEventThrottle={200} contentContainerStyle={{ padding: space[4], paddingBottom: space[4] + insetInferior, gap: space[4] }}>
      {!conBarra ? (
        <View style={{ gap: space[1] }}>
          <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>{esProveedor ? cliente.razonSocial : direccionDeEntrega(cliente)}</Text>
          {nombre && !esProveedor ? <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>{nombre}</Text> : null}
        </View>
      ) : null}
      {guardados.length ? <AvisoGuardado guardadoA={Math.min(...guardados)} /> : null}
      {/* Tablet: the form column, lined up to the left with the movements table below. */}
      {verCuenta && isTabletLandscape ? <FormContainer style={{ alignSelf: 'flex-start' }}>{registrarCobro}</FormContainer> : null}

      {!verCuenta ? <Notice tone="info">{`No tenés acceso a la cuenta corriente de este ${esProveedor ? 'proveedor' : 'cliente'}.`}</Notice> : null}

      {verCuenta ? (
        <>
          {estado.isLoading ? <Esqueletos bloques={[{ alto: 180, radio: radii.hoja, testID: 'esqueleto-hero' }]} /> : null}
          {(estado.error && !conservaLoGuardado(estado.error, !!e)) || (!e && estado.fetchStatus === 'paused') ? <Notice tone="peligro">{mensajeDeConsulta(estado, 'No se pudo cargar la cuenta.')}</Notice> : null}
          {e && esProveedor ? (
            <>
              <HeroSaldo {...heroDeProveedor({ saldoAmount: e.saldoActual, saldoTstAmount: e.saldoTst, saldoNormalAmount: e.saldoNormal })} vencido={null} tope={null} disponible={null} />
              <SaldosPorCuenta tst={e.saldoTst} normal={e.saldoNormal} />
              {e.saldoAFavor > 0 ? (
                <Tarjeta>
                  <TotalsRow label="A favor" importe={e.saldoAFavor} />
                </Tarjeta>
              ) : null}
            </>
          ) : null}
          {e && !esProveedor ? (
            <>
              <HeroSaldo
                saldo={e.saldoActual}
                vencido={vencida ? e.deudaVencida : null}
                diasDeudaMasVieja={cliente.diasDeudaMasVieja}
                tope={cliente.topeCredito != null && cliente.topeCredito > 0 ? cliente.topeCredito : null}
                disponible={typeof e.creditoDisponible === 'number' ? e.creditoDisponible : null}
                accessibilityLabel={`Saldo: ${formatImporte(e.saldoActual)}`}
              />
              <SaldosPorCuenta tst={e.saldoTst} normal={e.saldoNormal} />
              <AvisoPagadoAlChofer monto={e.pagadoAlChoferSinRendir} testID="aviso-pagado-al-chofer" />
              {/* El resto como los totales del carrito (frame 13). */}
              {cliente.topeCredito != null || e.saldoAFavor > 0 || vencida || typeof e.creditoDisponible === 'number' ? (
                <Tarjeta>
                  {cliente.topeCredito != null ? <TotalsRow label="Tope de crédito" importe={cliente.topeCredito} /> : null}
                  <CreditoDelCliente estado={e} sinAviso />
                  {e.saldoAFavor > 0 ? <TotalsRow label="A favor" importe={e.saldoAFavor} /> : null}
                </Tarjeta>
              ) : null}
              {vencida ? <Notice tone="advertencia">{AVISO_DEUDA_VENCIDA}</Notice> : null}
            </>
          ) : null}
        </>
      ) : null}

      {verCuenta && !esProveedor ? <Notice tone="info">{AVISO_CADA_COBRO}</Notice> : null}

      {verCuenta ? (
        <View style={{ gap: space[3] }}>
          <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>Movimientos</Text>
          {/* S2: el estado de cuenta en PDF o Excel para mandárselo al socio (MOD_CC o MOD_CLIENTES, como el export). */}
          {puedeExportar ? (
            <FormContainer style={{ alignSelf: 'flex-start' }}>
              <Button label="Estado de cuenta" icon={FileText} variant="secundario" onPress={() => setCompartiendo(true)} />
            </FormContainer>
          ) : null}
          <Segmented options={FILTROS} value={filtro} onChange={setFiltro} accessibilityLabel="Cuenta" />
          <View accessibilityRole="radiogroup" accessibilityLabel="Período" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {PERIODOS_DE_CUENTA.map(p => (
              <FiltroChip key={p.valor} label={p.label} activo={periodo === p.valor} onPress={() => setPeriodo(periodo === p.valor ? null : p.valor)} />
            ))}
          </View>
          {/* TODO API: "Saldo al 01/10" inicial. */}
          {movs.cargando ? <Esqueletos bloques={FILAS_CARGANDO} /> : null}
          {(movs.error && movs.guardadoA == null) || movs.enPausa ? <Notice tone="peligro">{mensajeDeConsulta({ error: movs.error, fetchStatus: movs.enPausa ? 'paused' : undefined }, 'No se pudieron cargar los movimientos.')}</Notice> : null}
          {!movs.cargando && !movs.enPausa && (!movs.error || movs.guardadoA != null) && movs.movimientos.length === 0 ? (
            <Tarjeta>
              <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{periodo ? 'No hay movimientos en este período.' : 'No hay movimientos en esta cuenta.'}</Text>
            </Tarjeta>
          ) : null}
          {movs.movimientos.length > 0 ? (
            <View testID="lista-movimientos" style={{ gap: space[2], ...(isTabletLandscape ? { maxWidth: 760 } : null) }}>
              {movs.movimientos.map(m => (
                <Movimiento key={`${m.cuenta}-${m.id}`} m={m} tabla={isTabletLandscape} esProveedor={esProveedor} />
              ))}
            </View>
          ) : null}
          {movs.errorPaginaSiguiente ? (
            <>
              <Notice tone="peligro">{mensajeDelServidor(movs.errorPaginaSiguiente, 'No se pudieron cargar los movimientos anteriores.')}</Notice>
              <Button label="Reintentar" variant="secundario" loading={movs.cargandoMas} onPress={movs.reintentar} />
            </>
          ) : movs.hayMas ? (
            <Button label="Ver movimientos anteriores" variant="secundario" loading={movs.cargandoMas} onPress={movs.cargarMas} />
          ) : null}
        </View>
      ) : null}
    </ScrollView>
    {verCuenta && !isTabletLandscape ? (
      // Pie del carrito (frame 13): el saldo a la izquierda y "Cobrar" como botón principal.
      <View testID="pie-cuenta" style={{ padding: space[4], backgroundColor: c.bg }}>
        <FormContainer style={{ gap: space[2] }}>
          {e ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] }}>
              <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{esProveedor ? saldoEnPalabras(e.saldoActual, 'proveedor').palabra : 'Saldo'}</Text>
              {esProveedor && e.saldoActual === 0 ? null : (
                <Text style={[typeScale.titulo, importe, { color: c.text }]}>{formatImporte(esProveedor ? Math.abs(e.saldoActual) : e.saldoActual)}</Text>
              )}
            </View>
          ) : null}
          {registrarCobro}
        </FormContainer>
      </View>
    ) : null}
    {verCuenta && puedeExportar ? (
      <HojaEstadoDeCuenta esProveedor={esProveedor} socio={compartiendo ? { id: socioId, razonSocial: cliente.razonSocial } : null} onClose={() => setCompartiendo(false)} />
    ) : null}
    </View>
  )
}
