import { ErrorDeConsulta } from '@/core/ui/estados'
import { useSinSenalParaAbrir } from '@/core/network/sinConexion'
import React, { useState } from 'react'
import { Linking, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Banknote, MapPin, MessageCircle, Pencil, Phone, ShoppingCart } from 'lucide-react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { useResponsive } from '@/libs/useResponsive'
import { fichaEnColumnas } from '@/libs/paneles'
import { conservaLoGuardado, guardadoMasViejo } from '@/core/api/errores'
import {
  AvisoPagadoAlChofer, Button, Notice, PieFijo, Segmented, TopBar, formatImporte, useColumnaDeFormulario, useInsetInferior,
} from '@/core/ui/fw'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { useSocio } from '@/libs/api-client/socios'
import { useVentas } from '@/libs/api-client/ventas'
import { useEstadoCuentaSocio } from '@/features/cuentas/api/queries'
import { usePermissions } from '@/core/auth/RequirePermission'
import { usePuedeCobrar } from '@/features/cuentas/lib/permiso'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { SolicitudCambioSheet } from './SolicitudCambio'
import { Esqueletos, FICHA_CARGANDO } from '@/core/ui/estados/Esqueletos'
import { useVenderA } from '@/features/venta-nueva/hooks/useVenderA'
import { urlLlamar, urlMapa, urlWhatsApp } from '../lib/contacto'
import { direccionDeEntrega, nombreDelCliente } from '@/core/utils/cliente'
import { saldoEnPalabras } from '@/features/socios/lib/saldo'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'
import { Accion, CRECE } from '@/features/socios/components/PiezasDeFicha'
import { ComprasDelCliente } from './ComprasDelCliente'
import { CuentaDelCliente } from './CuentaDelCliente'
import { DatosDelCliente } from './DatosDelCliente'
import { HojaEditarCliente } from './HojaEditarCliente'
import { CLIENTE_DE_OTRO } from './ClienteCard'
import { HeroSaldo } from './SaldoDelCliente'

export { AVISO_CONDICION_PAGO } from './DatosDelCliente'
export const MOTIVO_SIN_COBRO = 'No tenés permiso para cobrar'

type Solapa = 'cuenta' | 'compras' | 'datos'

/**
 * Ficha de un cliente: dirección como título, contacto y vendedor, acciones, saldo y las solapas Cuenta, Compras y Datos
 * (en tablet apaisada, Cuenta y Datos lado a lado). La cuenta solo si el servidor la deja ver.
 * `conBarra`: en teléfono pone su propia barra; en el panel de la tablet la barra es la de la lista.
 */
export function FichaCliente({ id, conBarra = false }: { id: string; conBarra?: boolean }) {
  const insetInferior = useInsetInferior()
  const columna = useColumnaDeFormulario()
  const { width } = useResponsive()
  const ancha = fichaEnColumnas(width, { conLista: !conBarra })
  const c = useColors()
  const router = useRouter()
  const { canUpdate, canDo } = usePermissions()
  const puedeCobrarPagos = usePuedeCobrar()
  const venderA = useVenderA()
  const [pidiendoCambio, setPidiendoCambio] = useState(false)
  const [paso, setPaso] = useState<PasoDeEdicion | null>(null)
  const [elegida, setElegida] = useState<Solapa | null>(null)
  const socio = useSocio(id)
  const { data: cliente, isLoading, error } = socio
  const sinSenal = useSinSenalParaAbrir(socio)
  const verCuenta = !!cliente?.puedeVerCuentaCorriente
  const cuenta = useEstadoCuentaSocio(id, verCuenta)
  const ventas = useVentas({ clienteId: id, pageSize: 3 }, { enabled: !!cliente })

  const barra = conBarra ? <TopBar title="Cliente" leading={{ kind: 'atras', onPress: () => router.back() }} /> : null
  if (isLoading) {
    return (
      <View style={{ flex: 1 }}>
        {barra}
        <View style={{ padding: space[4] }}>
          <Esqueletos bloques={FICHA_CARGANDO} />
        </View>
      </View>
    )
  }
  if (sinSenal) {
    return (
      <View style={{ flex: 1 }}>
        {barra}
        <ErrorDeConsulta error={error} sinConexion titulo="No se pudo abrir el cliente." onReintentar={() => { void socio.refetch() }} />
      </View>
    )
  }
  if ((error && !conservaLoGuardado(error, !!cliente)) || !cliente) {
    return (
      <View style={{ flex: 1 }}>
        {barra}
        <View style={{ padding: space[4] }}>
          <Notice tone="peligro">{mensajeDelServidor(error, 'No se pudo abrir el cliente.')}</Notice>
        </View>
      </View>
    )
  }

  // Una sola marca para toda la ficha, con la hora de lo más viejo que se está mostrando.
  const guardadoA = guardadoMasViejo(socio, cuenta, ventas)
  const direccion = direccionDeEntrega(cliente)
  const subtitulo = [nombreDelCliente(cliente), cliente.localidad?.trim()].filter(Boolean).join(' · ')
  const contacto = cliente.nombreContacto?.trim()
  const vendedor = cliente.vendedorResponsableNombre?.trim()
  const responsables = [contacto ? `Contacto: ${contacto}` : '', cliente.deLaCasa ? 'Cliente de la casa' : vendedor ? `Vende: ${vendedor}` : ''].filter(Boolean).join(' · ')
  const telefono = cliente.telefono?.trim()
  const whatsapp = urlWhatsApp(telefono)
  const puedeEditar = cliente.puedeEditar && canUpdate('MOD_CLIENTES')
  // El vendedor con Clientes:Create sobre un cliente propio solo pide el cambio (el servidor lo acepta con Create); editar directo sigue pidiendo Update.
  const puedeSolicitar = cliente.puedeEditar && (canUpdate('MOD_CLIENTES') || canDo('MOD_CLIENTES', 'create'))
  const estado = verCuenta ? cuenta.data : undefined
  // La pantalla de cobro pide los medios y las cajas abiertas: MOD_PAGOS:Read además de Create.
  const puedeCobrar = verCuenta && puedeCobrarPagos
  const alVender = venderA ? () => router.push(venderA(id) as never) : null
  const hayPie = !!alVender || verCuenta
  const alCobrar = () => router.push({ pathname: '/(tabs)/cuentas/cobro', params: { socioId: id } })

  // Con la cuenta visible el saldo sale del estado de cuenta; sin ella, del detalle y solo si el servidor deja verlo.
  const saldo = verCuenta ? estado?.saldoActual : cliente.puedeVerSaldo ? cliente.saldoAmount : undefined
  const enPalabras = typeof saldo === 'number' ? saldoEnPalabras(saldo, 'cliente') : null
  const alDia = enPalabras?.palabra === 'Al día'
  const tarjetaDeSaldo = enPalabras ? (
    <>
      <HeroSaldo
        saldo={enPalabras.monto}
        etiqueta={alDia ? 'Saldo' : enPalabras.palabra}
        cifra={alDia ? enPalabras.palabra : undefined}
        vencido={estado?.tieneDeudaVencida === true && typeof estado.deudaVencida === 'number' ? estado.deudaVencida : null}
        vencidoArriba
        diasDeudaMasVieja={cliente.diasDeudaMasVieja}
        tope={estado && cliente.topeCredito != null && cliente.topeCredito > 0 ? cliente.topeCredito : null}
        disponible={typeof estado?.creditoDisponible === 'number' ? estado.creditoDisponible : null}
        desglose={estado ? { tst: estado.saldoTst, normal: estado.saldoNormal } : undefined}
        accessibilityLabel={alDia ? enPalabras.palabra : `${enPalabras.palabra} ${formatImporte(enPalabras.monto)}`}
      />
      <AvisoPagadoAlChofer monto={estado?.pagadoAlChoferSinRendir} testID="aviso-pagado-al-chofer" />
    </>
  ) : !cliente.puedeVerSaldo ? (
    <View style={{ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana, padding: space[5] }}>
      <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>{CLIENTE_DE_OTRO}</Text>
    </View>
  ) : null

  const solapas = [
    ...(verCuenta ? [{ value: 'cuenta' as const, label: 'Cuenta' }] : []),
    { value: 'compras' as const, label: 'Compras' },
    { value: 'datos' as const, label: 'Datos' },
  ]
  const solapa = elegida ?? solapas[0].value
  const solapaDeCuenta = verCuenta ? <CuentaDelCliente cliente={cliente} cuenta={cuenta} /> : null
  const datos = (
    <DatosDelCliente
      cliente={cliente}
      estado={estado}
      puedeEditar={puedeEditar}
      puedeSolicitar={puedeSolicitar}
      onEditar={setPaso}
      onPedirCambio={() => setPidiendoCambio(true)}
    />
  )

  return (
    <View style={{ flex: 1 }}>
      {barra}
      <ScrollView testID="ficha-scroll" contentContainerStyle={[{ padding: space[4], paddingBottom: space[4] + (hayPie ? 0 : insetInferior), gap: space[4] }, ancha ? null : columna]}>
        <View style={{ gap: space[1] }}>
          <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>{direccion}</Text>
          {subtitulo ? <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>{subtitulo}</Text> : null}
          {responsables ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{responsables}</Text> : null}
        </View>
        {guardadoA ? <AvisoGuardado guardadoA={guardadoA} /> : null}

        <View testID="ficha-acciones" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {whatsapp ? <Accion icono={MessageCircle} label="WhatsApp" onPress={() => Linking.openURL(whatsapp)} /> : null}
          {telefono ? <Accion icono={Phone} label="Llamar" onPress={() => Linking.openURL(urlLlamar(telefono))} /> : null}
          {cliente.direccion?.trim() ? <Accion icono={MapPin} label="Cómo llegar" onPress={() => Linking.openURL(urlMapa(cliente.direccion ?? ''))} /> : null}
          {puedeEditar ? <Accion icono={Pencil} label="Editar" onPress={() => setPaso('elegir')} /> : null}
        </View>

        {ancha ? (
          <>
            <View testID="ficha-dos-columnas" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[4] }}>
              <View style={{ flex: 1, minWidth: 0, gap: space[3] }}>
                {tarjetaDeSaldo}
                {solapaDeCuenta}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>{datos}</View>
            </View>
            <ComprasDelCliente ventas={ventas} />
          </>
        ) : (
          <>
            {/* En Datos no va el saldo: así los datos se ven sin bajar. El aviso de cliente ajeno queda siempre. */}
            {solapa === 'datos' && enPalabras ? null : tarjetaDeSaldo}
            <Segmented options={solapas} value={solapa} onChange={setElegida} accessibilityLabel="Secciones de la ficha" />
            {solapa === 'cuenta' ? solapaDeCuenta : null}
            {solapa === 'compras' ? <ComprasDelCliente ventas={ventas} /> : null}
            {solapa === 'datos' ? datos : null}
          </>
        )}
      </ScrollView>

      {hayPie ? (
        <PieFijo testID="ficha-pie" fondo="bg">
          <View testID="ficha-pie-botones" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {alVender ? (
              <View style={CRECE}>
                <Button label="Nueva venta" icon={ShoppingCart} variant={verCuenta ? 'secundario' : 'primario'} onPress={alVender} />
              </View>
            ) : null}
            {verCuenta ? (
              <View style={CRECE}>
                <Button label="Cobrar" icon={Banknote} variant="primario" disabled={!puedeCobrar} onPress={alCobrar} />
              </View>
            ) : null}
          </View>
          {verCuenta && !puedeCobrar ? <MotivoDeshabilitado>{MOTIVO_SIN_COBRO}</MotivoDeshabilitado> : null}
        </PieFijo>
      ) : null}

      <HojaEditarCliente id={id} paso={paso} onClose={() => setPaso(null)} />
      <SolicitudCambioSheet visible={pidiendoCambio} cliente={cliente} onCerrar={() => setPidiendoCambio(false)} />
    </View>
  )
}
