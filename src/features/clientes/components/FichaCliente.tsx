import React, { useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ChevronRight, FilePen, FileText, HandCoins, MapPin, MessageCircle, Pencil, Phone, ShoppingCart } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { formatearCuit } from '@/libs/reglas/cuit'
import { formatearTelefono } from '@/libs/reglas/telefono'
import { conservaLoGuardado, guardadoMasViejo } from '@/core/api/errores'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { AvisoPagadoAlChofer, Button, Notice, PieFijo, Segmented, StatusChip, TopBar, TotalsRow, chipForEstado, formatImporte, useColumnaDeFormulario, useInsetInferior } from '@/core/ui/fw'
import { MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { useSocio } from '@/libs/api-client/socios'
import { useVentas } from '@/libs/api-client/ventas'
import { HojaEstadoDeCuenta } from '@/features/deudores/components/HojaEstadoDeCuenta'
import { usePuedeExportarEstadoDeCuenta } from '@/features/deudores/lib/permiso'
import { useEstadoCuentaSocio } from '@/features/cuentas/api/queries'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { usePermissions } from '@/core/auth/RequirePermission'
import { usePuedeCobrar } from '@/features/cuentas/lib/permiso'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { puedePedirCambio } from '@/features/socios/lib/camposSensibles'
import { formatToLocalTime } from '@/core/utils/fecha'
import { AVISO_DEUDA_VENCIDA, CreditoDelCliente } from './CreditoDelCliente'
import { SolicitudCambioSheet } from './SolicitudCambio'
import { LocalesDeEntrega } from './LocalesDeEntrega'
import { HeroSaldo, SaldosPorCuenta } from './SaldoDelCliente'
import { Esqueletos, FICHA_CARGANDO, FILAS_CARGANDO } from '@/core/ui/estados/Esqueletos'
import { Accion, Dato } from '@/features/socios/components/PiezasDeFicha'
import { FilaBloqueada } from '@/features/socios/components/FilaBloqueada'
import { useVenderA } from '@/features/venta-nueva/hooks/useVenderA'
import { numeroDeVenta } from '@/features/venta-nueva/lib/ventaGuardada'
import { urlLlamar, urlWhatsApp } from '../lib/contacto'
import { direccionDeEntrega, nombreDelCliente, textoCondicionPago } from '@/core/utils/cliente'

export const AVISO_CONDICION_PAGO = 'Solo la cambia quien puede autorizar ventas'

type Solapa = 'compras' | 'cuenta' | 'datos'

/**
 * Ficha de un cliente (láminas Ficha del cliente y TabClientes): dirección como título, nombre aparte,
 * acciones, resumen de la cuenta y tres solapas (Compras, Cuenta, Datos). Lo que la web decidió se respeta:
 * cuenta solo si el servidor la deja ver, Editar si el servidor dice que es de tu cartera, dirección,
 * razón social y CUIT solo por administrador (los demás piden el cambio).
 * Visual de la propuesta "Clientes como venta" (frames 5 a 12): hero de saldo, tarjetas sin borde y el pie de la venta.
 */
export const MOTIVO_SIN_COBRO = 'No tenés permiso para cobrar'

/** Tarjeta sin borde de la ficha (v2). */
function Tarjeta({ children, testID, sinRelleno = false }: { children: React.ReactNode; testID?: string; sinRelleno?: boolean }) {
  const c = useColors()
  return (
    <View testID={testID} style={{ backgroundColor: c.surface, borderRadius: radii.tarjeta, overflow: 'hidden', ...(sinRelleno ? {} : { padding: space[4], gap: space[3] }) }}>
      {children}
    </View>
  )
}

function Titulo({ children }: { children: string }) {
  const c = useColors()
  return <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>{children}</Text>
}

/**
 * `conBarra`: en teléfono la ficha pone su propia barra superior (dirección y nombre en el título, lápiz de
 * editar); en el panel de la tablet la barra es la de la lista.
 */
export function FichaCliente({ id, conBarra = false }: { id: string; conBarra?: boolean }) {
  const insetInferior = useInsetInferior()
  const columna = useColumnaDeFormulario()
  const c = useColors()
  const router = useRouter()
  const { canUpdate, canDo } = usePermissions()
  const puedeCobrarPagos = usePuedeCobrar()
  const venderA = useVenderA()
  const [pidiendoCambio, setPidiendoCambio] = useState(false)
  const [compartiendo, setCompartiendo] = useState(false)
  const puedeExportar = usePuedeExportarEstadoDeCuenta()
  const [solapa, setSolapa] = useState<Solapa>('compras')
  const puedeAutorizar = useAuthStore(s => s.hasCapability('CAP_AUTORIZAR_VENTA'))
  const esAdmin = useAuthStore(s => s.isAdmin())
  const socio = useSocio(id)
  const { data: cliente, isLoading, error } = socio
  const verCuenta = !!cliente?.puedeVerCuentaCorriente
  const cuenta = useEstadoCuentaSocio(id, verCuenta)
  const ventas = useVentas({ clienteId: id, pageSize: 3 }, { enabled: !!cliente })

  const barraSimple = conBarra ? <TopBar title="Cliente" leading={{ kind: 'atras', onPress: () => router.back() }} /> : null
  if (isLoading) {
    return (
      <View style={{ flex: 1 }}>
        {barraSimple}
        <View style={{ padding: space[4] }}>
          <Esqueletos bloques={FICHA_CARGANDO} />
        </View>
      </View>
    )
  }
  if ((error && !conservaLoGuardado(error, !!cliente)) || !cliente) {
    return (
      <View style={{ flex: 1 }}>
        {barraSimple}
        <View style={{ padding: space[4] }}>
          <Notice tone="peligro">{mensajeDelServidor(error, 'No se pudo abrir el cliente.')}</Notice>
        </View>
      </View>
    )
  }

  // Una sola marca para toda la ficha, con la hora de lo más viejo que se está mostrando.
  const guardadoA = guardadoMasViejo(socio, cuenta, ventas)
  const direccion = direccionDeEntrega(cliente)
  const nombre = nombreDelCliente(cliente)
  const telefono = cliente.telefono?.trim()
  const whatsapp = urlWhatsApp(telefono)
  const ultimas = ventas.data?.items ?? []
  const ventasGuardadas = conservaLoGuardado(ventas.error, !!ventas.data)
  const puedeEditar = cliente.puedeEditar && canUpdate('MOD_CLIENTES')
  // El vendedor con Clientes:Create sobre un cliente propio solo pide el cambio (el servidor lo acepta con Create); editar directo sigue pidiendo Update.
  const puedeSolicitar = cliente.puedeEditar && (canUpdate('MOD_CLIENTES') || canDo('MOD_CLIENTES', 'create'))
  const estado = cuenta.data
  const vencido = estado?.tieneDeudaVencida === true && typeof estado.deudaVencida === 'number' ? estado.deudaVencida : null
  const disponible = typeof estado?.creditoDisponible === 'number' ? estado.creditoDisponible : null
  // La pantalla de cobro pide los medios y las cajas abiertas: MOD_PAGOS:Read además de Create.
  const puedeCobrar = verCuenta && puedeCobrarPagos
  const subtitulo = [nombre, cliente.localidad?.trim()].filter(Boolean).join(' · ')
  const tope = cliente.topeCredito != null && cliente.topeCredito > 0 ? cliente.topeCredito : null
  // Cobrar es siempre la acción primaria; Nueva venta, la secundaria (lámina clientes-ficha).
  const alVender = venderA ? () => router.push(venderA(id) as never) : null
  const hayPie = !!alVender || verCuenta
  const alCobrar = () => router.push({ pathname: '/(tabs)/cuentas/cobro', params: { socioId: id } })
  const solapas = [
    { value: 'compras' as const, label: 'Compras' },
    ...(verCuenta ? [{ value: 'cuenta' as const, label: 'Cuenta' }] : []),
    { value: 'datos' as const, label: 'Datos' },
  ]
  const vencidaConImporte = estado?.tieneDeudaVencida === true && typeof estado.deudaVencida === 'number'

  return (
    <View style={{ flex: 1 }}>
      {conBarra ? (
        <TopBar
          lineasMultiples
          title={direccion}
          subtitle={subtitulo || undefined}
          leading={{ kind: 'atras', onPress: () => router.back() }}
          actions={puedeEditar ? [{ icon: Pencil, accessibilityLabel: 'Editar', onPress: () => router.push({ pathname: '/(tabs)/socios/nuevo', params: { id } }) }] : []}
        />
      ) : null}
      <ScrollView testID="ficha-scroll" contentContainerStyle={[{ padding: space[4], paddingBottom: space[4] + (hayPie ? 0 : insetInferior), gap: space[4] }, columna]}>
        {!conBarra ? (
          <View style={{ gap: space[1] }}>
            <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>{direccion}</Text>
            {subtitulo ? <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>{subtitulo}</Text> : null}
          </View>
        ) : null}
        {guardadoA ? <AvisoGuardado guardadoA={guardadoA} /> : null}

        <View style={{ flexDirection: 'row', gap: space[2] }}>
          {telefono ? <Accion icono={Phone} label="Llamar" onPress={() => Linking.openURL(urlLlamar(telefono))} /> : null}
          {whatsapp ? <Accion icono={MessageCircle} label="WhatsApp" onPress={() => Linking.openURL(whatsapp)} /> : null}
          {cliente.direccion?.trim() ? (
            <Accion
              icono={MapPin}
              label="Cómo llegar"
              onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cliente.direccion)}`)}
            />
          ) : null}
          {!conBarra && puedeEditar ? (
            <Accion icono={Pencil} label="Editar" onPress={() => router.push({ pathname: '/(tabs)/socios/nuevo', params: { id } })} />
          ) : null}
        </View>

        {estado ? (
          <>
            <HeroSaldo
              saldo={estado.saldoActual}
              vencido={vencido}
              diasDeudaMasVieja={cliente.diasDeudaMasVieja}
              tope={tope}
              disponible={disponible}
              accessibilityLabel={`Saldo ${formatImporte(estado.saldoActual)}`}
            />
            <SaldosPorCuenta tst={estado.saldoTst} normal={estado.saldoNormal} />
            <AvisoPagadoAlChofer monto={estado.pagadoAlChoferSinRendir} testID="aviso-pagado-al-chofer" />
          </>
        ) : null}

        <Segmented options={solapas} value={solapa} onChange={setSolapa} accessibilityLabel="Secciones de la ficha" />

        {solapa === 'compras' ? (
          <View style={{ gap: space[3] }}>
            <Titulo>Últimas compras</Titulo>
            {ventas.isLoading ? <Esqueletos bloques={FILAS_CARGANDO} /> : null}
            {ventas.error && !ventasGuardadas ? <Notice tone="peligro">{mensajeDelServidor(ventas.error, 'No se pudieron cargar las ventas.')}</Notice> : null}
            {!ventas.isLoading && (!ventas.error || ventasGuardadas) && ultimas.length === 0 ? (
              <Tarjeta>
                <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Todavía no tiene ventas.</Text>
              </Tarjeta>
            ) : null}
            {ultimas.length > 0 ? (
              <Tarjeta testID="lista-ultimas-ventas" sinRelleno>
                {ultimas.map((v, i) => {
                  const chip = chipForEstado('venta', v.estado)
                  const tipo = v.tipoOperacion === 1 ? 'Presupuesto' : 'Pedido'
                  return (
                    <Pressable
                      key={v.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${numeroDeVenta(v) ?? 'Venta'}, ${tipo}, ${formatImporte(v.totalAmount)}`}
                      onPress={() => router.push({ pathname: '/(tabs)/ventas/[id]', params: { id: v.id } })}
                      android_ripple={{ color: c.surface2 }}
                      style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingLeft: space[4], paddingRight: space[3] }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{numeroDeVenta(v) ?? '—'}</Text>
                        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`${formatToLocalTime(v.fecha, 'EEE d/M')} · ${tipo}`}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: space[1] }}>
                        <Text style={[typeScale.titulo, importe, { color: c.text }]}>{formatImporte(v.totalAmount)}</Text>
                        {chip ? <StatusChip estado={chip.estado} label={chip.label} /> : null}
                      </View>
                      <ChevronRight testID="venta-chevron" size={20} color={c.textSecondary} />
                    </Pressable>
                  )
                })}
              </Tarjeta>
            ) : null}
          </View>
        ) : null}

        {solapa === 'cuenta' && verCuenta ? (
          <View style={{ gap: space[3] }}>
            <Titulo>Cuenta corriente</Titulo>
            {cuenta.isLoading ? <Esqueletos bloques={FILAS_CARGANDO} /> : null}
            {cuenta.error && !conservaLoGuardado(cuenta.error, !!estado) ? <Notice tone="peligro">{mensajeDelServidor(cuenta.error, 'No se pudo cargar la cuenta.')}</Notice> : null}
            {estado ? (
              <>
                {/* Totales como los del carrito (frame 6): renglones chicos y el saldo como renglón final destacado. */}
                <Tarjeta testID="totales-cuenta">
                  {cliente.topeCredito != null ? <TotalsRow label="Tope de crédito" importe={cliente.topeCredito} /> : null}
                  <CreditoDelCliente estado={estado} sinAviso />
                  {estado.saldoAFavor > 0 ? <TotalsRow label="A favor" importe={estado.saldoAFavor} /> : null}
                  <TotalsRow label="Saldo" importe={estado.saldoActual} destacado />
                </Tarjeta>
                {vencidaConImporte ? <Notice tone="advertencia">{AVISO_DEUDA_VENCIDA}</Notice> : null}
                {puedeExportar ? <Button label="Estado de cuenta" icon={FileText} variant="secundario" onPress={() => setCompartiendo(true)} /> : null}
              </>
            ) : null}
          </View>
        ) : null}

        {solapa === 'datos' ? (
          <Tarjeta>
            <Dato etiquetaChica etiqueta="Dirección de entrega" valor={cliente.direccion} />
            <Dato etiquetaChica etiqueta="Localidad" valor={cliente.localidad} />
            <Dato etiquetaChica etiqueta="Contacto" valor={cliente.nombreContacto} />
            <Dato etiquetaChica etiqueta="Teléfono" valor={formatearTelefono(cliente.telefono) ?? cliente.telefono} />
            <Dato etiquetaChica etiqueta="Razón social" valor={cliente.razonSocial} />
            <Dato etiquetaChica etiqueta="CUIT" valor={formatearCuit(cliente.cuit)} />
            <Dato etiquetaChica etiqueta="Condición frente al IVA" valor={cliente.condicionIva} />
            <Dato etiquetaChica etiqueta="Email" valor={cliente.email} />
            {/* Solo con el servidor nuevo (forward-system #896): uno anterior no manda el nombre y no se muestra nada. */}
            <Dato etiquetaChica etiqueta="Vendedor" valor={cliente.vendedorResponsableNombre} />
            {/* La dirección, la razón social y el CUIT solo los cambia un administrador (regla de la web); el resto los pide. */}
            {puedePedirCambio(esAdmin, puedeSolicitar) ? (
              <Button label="Pedir cambio" variant="secundario" icon={FilePen} onPress={() => setPidiendoCambio(true)} />
            ) : null}
            <View style={{ height: space[2] }} />
            {puedeAutorizar ? (
              <Dato etiquetaChica etiqueta="Condición de pago" valor={textoCondicionPago(cliente.condicionPago)} />
            ) : (
              <FilaBloqueada etiqueta="Condición de pago" valor={textoCondicionPago(cliente.condicionPago)} razon={AVISO_CONDICION_PAGO} />
            )}
          </Tarjeta>
        ) : null}
        {solapa === 'datos' ? <LocalesDeEntrega clienteId={id} puedeAgregar={puedeSolicitar} /> : null}
      </ScrollView>

      {hayPie ? (
        <PieFijo testID="ficha-pie" fondo="bg">
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            {alVender ? (
              <View style={{ flex: 1 }}>
                <Button label="Nueva venta" icon={ShoppingCart} variant="secundario" onPress={alVender} />
              </View>
            ) : null}
            {verCuenta ? (
              <View style={{ flex: 1 }}>
                <Button label="Cobrar" icon={HandCoins} variant="primario" disabled={!puedeCobrar} onPress={alCobrar} />
              </View>
            ) : null}
          </View>
          {verCuenta && !puedeCobrar ? <MotivoDeshabilitado>{MOTIVO_SIN_COBRO}</MotivoDeshabilitado> : null}
        </PieFijo>
      ) : null}

      <HojaEstadoDeCuenta socio={compartiendo ? { id, razonSocial: cliente.razonSocial } : null} onClose={() => setCompartiendo(false)} />
      <SolicitudCambioSheet visible={pidiendoCambio} cliente={cliente} onCerrar={() => setPidiendoCambio(false)} />
    </View>
  )
}
