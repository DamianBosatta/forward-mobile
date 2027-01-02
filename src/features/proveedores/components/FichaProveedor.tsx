import { ErrorDeConsulta } from '@/core/ui/estados'
import { useSinSenalParaAbrir } from '@/core/network/sinConexion'
import React, { useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Banknote, MapPin, MessageCircle, Pencil, Phone, ShoppingCart } from 'lucide-react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { conservaLoGuardado, guardadoMasViejo } from '@/core/api/errores'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { Button, Notice, PieFijo, Segmented, TopBar, useColumnaDeFormulario, useInsetInferior } from '@/core/ui/fw'
import { useSocio } from '@/libs/api-client/socios'
import { useResponsive } from '@/libs/useResponsive'
import { fichaEnColumnas } from '@/libs/paneles'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { usePermissions } from '@/core/auth/RequirePermission'
import { direccionConLocalidad } from '@/core/utils/cliente'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { Accion, CRECE } from '@/features/socios/components/PiezasDeFicha'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'
import { SolicitudCambioSheet } from '@/features/clientes/components/SolicitudCambio'
import { HeroSaldo } from '@/features/clientes/components/SaldoDelCliente'
import { Esqueletos, FICHA_CARGANDO } from '@/core/ui/estados/Esqueletos'
import { urlLlamar, urlMapa, urlWhatsApp } from '@/features/clientes/lib/contacto'
import { usePuedeCobrar } from '@/features/cuentas/lib/permiso'
import { useComprasDelProveedor } from '../hooks/useProveedores'
import { AVISO_FALTAN_DATOS, condicionBreve } from '../lib/proveedor'
import { ComprasDelProveedor } from './ComprasDelProveedor'
import { CuentaDelProveedor, heroDeProveedor } from './CuentaDelProveedor'
import { DatosDelProveedor } from './DatosDelProveedor'
import { HojaEditarProveedor } from './HojaEditarProveedor'

type Solapa = 'cuenta' | 'compras' | 'datos'

const SOLAPAS: { value: Solapa; label: string }[] = [
  { value: 'cuenta', label: 'Cuenta' },
  { value: 'compras', label: 'Compras' },
  { value: 'datos', label: 'Datos' },
]

/**
 * Ficha de un proveedor (maquetas "Clientes y Proveedores en la app"): razón social, dónde está y cómo se le paga;
 * acciones; lo que se le debe; solapas Cuenta, Compras y Datos; y "Nueva compra" y "Pagar" en el pie fijo. Si a la
 * ficha le entran (`fichaEnColumnas`), Cuenta y Datos van lado a lado y Compras debajo. Qué se ve lo decide el servidor (`puedeVerSaldo`,
 * `puedeVerCuentaCorriente`, `puedeEditar`) más los permisos de la persona; lo que no se puede ver no se pide.
 *
 * `conBarra`: en teléfono la ficha pone su propia barra; en el panel de la tablet la barra es la de la lista.
 */
export function FichaProveedor({ id, conBarra = false }: { id: string; conBarra?: boolean }) {
  const insetInferior = useInsetInferior()
  const columna = useColumnaDeFormulario()
  const { width } = useResponsive()
  const c = useColors()
  const router = useRouter()
  const { canUpdate, canRead, canCreate } = usePermissions()
  const puedePagar = usePuedeCobrar()
  const [pidiendoCambio, setPidiendoCambio] = useState(false)
  const [paso, setPaso] = useState<PasoDeEdicion | null>(null)
  const [elegida, setSolapa] = useState<Solapa | null>(null)
  const esAdmin = useAuthStore(s => s.isAdmin())
  const socio = useSocio(id)
  const { data: proveedor, isLoading, error } = socio
  const sinSenal = useSinSenalParaAbrir(socio)
  const compras = useComprasDelProveedor(id, !!proveedor)

  const barraSimple = conBarra ? <TopBar title="Proveedor" leading={{ kind: 'atras', onPress: () => router.back() }} /> : null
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
  if (sinSenal) {
    return (
      <View style={{ flex: 1 }}>
        {barraSimple}
        <ErrorDeConsulta error={error} sinConexion titulo="No se pudo abrir el proveedor." onReintentar={() => { void socio.refetch() }} />
      </View>
    )
  }
  if ((error && !conservaLoGuardado(error, !!proveedor)) || !proveedor) {
    return (
      <View style={{ flex: 1 }}>
        {barraSimple}
        <View style={{ padding: space[4] }}>
          <Notice tone="peligro">{mensajeDelServidor(error, 'No se pudo abrir el proveedor.')}</Notice>
        </View>
      </View>
    )
  }

  // Una sola marca para toda la ficha, con la hora de lo más viejo que se está mostrando.
  const guardadoA = guardadoMasViejo(socio, compras)
  const telefono = proveedor.telefono?.trim()
  const whatsapp = urlWhatsApp(telefono)
  const direccion = proveedor.direccion?.trim()
  const puedeEditar = proveedor.puedeEditar && canUpdate('MOD_PROVEEDORES')
  const condicion = condicionBreve(proveedor.condicionPago)
  const faltan = proveedor.condicionesDeCompraFaltantes?.length > 0 || !condicion
  const saldoVisible = proveedor.puedeVerSaldo && canRead('MOD_CC')
  const verCuenta = !!proveedor.puedeVerCuentaCorriente
  const ladoALado = verCuenta && fichaEnColumnas(width, { conLista: !conBarra })
  const solapas = verCuenta ? SOLAPAS : SOLAPAS.filter(o => o.value !== 'cuenta')
  const solapa = elegida && solapas.some(o => o.value === elegida) ? elegida : solapas[0].value
  const { saldoTstAmount: tst, saldoNormalAmount: normal } = proveedor
  const lugar = direccionConLocalidad(direccion, proveedor.localidad)
  const seLePaga = condicion
    ? `Se le paga ${proveedor.condicionPago?.tipo === 'Contado' ? 'al contado' : proveedor.condicionPago?.tipo === 'DiaFijoDelMes' ? condicion : `a ${condicion}`}`
    : null
  const contacto = proveedor.nombreContacto?.trim()
  const detalle = [contacto ? `Contacto: ${contacto}` : null, seLePaga].filter(Boolean).join(' · ')
  // Mismo permiso que el "+" de la lista de compras (MOD_COMPRAS crear). La compra nueva arranca con este proveedor ya elegido.
  const alComprar = canCreate('MOD_COMPRAS') ? () => router.push({ pathname: '/(tabs)/compras/nueva', params: { proveedor: id } } as never) : null
  const alPagar = puedePagar ? () => router.push({ pathname: '/(tabs)/tesoreria/pagos/pagar', params: { socioId: id } }) : null

  const hayPie = !!alComprar || !!alPagar

  const hero = saldoVisible ? (
    <HeroSaldo
      {...heroDeProveedor(proveedor)}
      vencido={null}
      tope={null}
      disponible={null}
      desglose={typeof tst === 'number' && typeof normal === 'number' ? { tst, normal } : undefined}
    />
  ) : null
  const cuenta = verCuenta ? (
    <CuentaDelProveedor id={id} razonSocial={proveedor.razonSocial} cuentaId={proveedor.cuentaId} cuentaNormalId={proveedor.cuentaNormalId} />
  ) : null
  const datos = (
    <DatosDelProveedor proveedor={proveedor} puedeEditar={puedeEditar} esAdmin={esAdmin} onEditar={setPaso} onPedirCambio={() => setPidiendoCambio(true)} />
  )

  return (
    <View style={{ flex: 1 }}>
      {barraSimple}
      <ScrollView testID="ficha-scroll" contentContainerStyle={[{ padding: space[4], paddingBottom: space[4] + (hayPie ? 0 : insetInferior), gap: space[4] }, ladoALado ? null : columna]}>
        <View style={{ gap: space[1] }}>
          <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>{proveedor.razonSocial}</Text>
          {lugar ? <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>{lugar}</Text> : null}
          {detalle ? <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>{detalle}</Text> : null}
        </View>
        {guardadoA ? <AvisoGuardado guardadoA={guardadoA} /> : null}

        <View testID="ficha-acciones" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {whatsapp ? <Accion icono={MessageCircle} label="WhatsApp" onPress={() => Linking.openURL(whatsapp)} /> : null}
          {telefono ? <Accion icono={Phone} label="Llamar" onPress={() => Linking.openURL(urlLlamar(telefono))} /> : null}
          {direccion ? (
            <Accion icono={MapPin} label="Cómo llegar" onPress={() => Linking.openURL(urlMapa(direccion))} />
          ) : null}
          {puedeEditar ? <Accion icono={Pencil} label="Editar" onPress={() => setPaso('elegir')} /> : null}
        </View>

        {!faltan ? null : puedeEditar ? (
          <Pressable accessibilityRole="button" accessibilityLabel={AVISO_FALTAN_DATOS} onPress={() => setPaso('pago')} android_ripple={{ color: c.border }}>
            <Notice tone="info">{AVISO_FALTAN_DATOS}</Notice>
          </Pressable>
        ) : <Notice tone="info">{AVISO_FALTAN_DATOS}</Notice>}

        {ladoALado ? (
          <>
            <View testID="ficha-columnas" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[4] }}>
              <View style={{ flex: 1, minWidth: 0, gap: space[4] }}>
                {hero}
                {cuenta}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>{datos}</View>
            </View>
            <ComprasDelProveedor compras={compras} />
          </>
        ) : (
          <>
            {/* En Datos no va el saldo: así los datos se ven sin bajar. */}
            {solapa === 'datos' ? null : hero}
            <Segmented options={solapas} value={solapa} onChange={setSolapa} accessibilityLabel="Secciones de la ficha" />
            {solapa === 'cuenta' ? cuenta : null}
            {solapa === 'compras' ? <ComprasDelProveedor compras={compras} /> : null}
            {solapa === 'datos' ? datos : null}
          </>
        )}
      </ScrollView>

      {hayPie ? (
        // El mismo pie que la ficha del cliente, también en el panel de la tablet.
        <PieFijo testID="pie-ficha-proveedor" fondo="bg">
          {/* Crecen desde su propio ancho: "Nueva compra" es más largo que "Pagar" y así entra en un renglón. */}
          <View testID="ficha-pie-botones" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {alComprar ? <View style={CRECE}><Button label="Nueva compra" icon={ShoppingCart} variant="secundario" onPress={alComprar} /></View> : null}
            {alPagar ? <View style={CRECE}><Button label="Pagar" icon={Banknote} onPress={alPagar} /></View> : null}
          </View>
        </PieFijo>
      ) : null}

      <SolicitudCambioSheet visible={pidiendoCambio} cliente={proveedor} onCerrar={() => setPidiendoCambio(false)} />
      <HojaEditarProveedor id={id} paso={paso} onClose={() => setPaso(null)} />
    </View>
  )
}
