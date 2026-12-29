import React, { useState } from 'react'
import { Linking, Text, View } from 'react-native'
import { PressableFx } from '@/core/ui/fw/PressableFx'
import { useRouter } from 'expo-router'
import { CreditCard, FileText, MessageCircle, type LucideIcon } from 'lucide-react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, formatImporte, pesoSemibold, useInsetInferior } from '@/core/ui/fw'
import { MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { getNotaEntregaUrl, getVentaPdfUrl, useAnularVenta, useConvertirPresupuesto } from '@/libs/api-client/ventas'
import type { VentaDetalleDto } from '@/libs/api-client/types'
import { sharePdf } from '@/features/pedidos/lib/sharePdf'
import { esError } from '@/core/api/errores'
import { avisar } from '@/core/avisos/avisar'
import { exigirJornada } from '@/features/jornada/lib/exigirJornada'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { codigoDeVenta, tipoDeVenta } from '@/features/venta-nueva/lib/ventaGuardada'
import { useReabrirPresupuesto } from '../hooks/useReabrirPresupuesto'
import { MOTIVO_ANULACION_WEB, type AccionesDeVenta as Acciones } from '../lib/accionesVenta'
import { mensajeWhatsAppVenta, urlWhatsAppVenta } from '../lib/whatsappVenta'
import { AnularVentaSheet } from './AnularVentaSheet'

interface Props {
  venta: VentaDetalleDto
  acciones: Acciones
  /** Al terminar de anular (el panel de la tablet se cierra; en teléfono se vuelve a la lista). */
  onAnulada: () => void
}

const MSG_CONVERTIR = '¿Convertir este presupuesto en pedido? Se reserva el stock y, si algún precio quedó por debajo del mínimo, va a necesitar autorización.'

/**
 * Lo que se hace con la venta: pasar el presupuesto a pedido (o reabrirlo si venció), editar y anular con motivo.
 * Qué se ve y qué queda deshabilitado lo decide `accionesDeVenta` (reglas de la web); acá solo se muestra.
 */
export function AccionesDeVenta({ venta, acciones, onAnulada }: Props) {
  const h = venta.venta
  const router = useRouter()
  const userId = useAuthStore((s) => s.user?.id) ?? ''
  const convertir = useConvertirPresupuesto()
  const reabrir = useReabrirPresupuesto()
  const anular = useAnularVenta()
  const [hoja, setHoja] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const aPedido = () => exigirJornada() && avisar('Pasar a pedido', MSG_CONVERTIR, [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: 'Pasar a pedido',
      onPress: () => void convertir.mutateAsync({ id: h.id, version: h.version, usuarioGeneradorId: userId }).then(
        () => avisar('Listo', 'El presupuesto pasó a pedido. Si algo necesita autorización, queda por autorizar.'),
        (e) => {
          // S14: la dirección del presupuesto se dio de baja; se elige otra editando el presupuesto.
          if (esError(e, 'VentaDireccionEntregaNoValida')) {
            avisar('No se pudo pasar a pedido', mensajeDelServidor(e), [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Elegir otra dirección', onPress: () => router.push(`/(tabs)/ventas/nueva?editar=${h.id}` as never) },
            ])
            return
          }
          avisar('No se pudo pasar a pedido', mensajeDelServidor(e))
        },
      ),
    },
  ])

  const confirmarAnular = async () => {
    setError(null)
    try {
      await anular.mutateAsync({ id: h.id, version: h.version, motivoAnulacion: MOTIVO_ANULACION_WEB })
      setHoja(false)
      onAnulada()
    } catch (e) {
      setError(mensajeDelServidor(e, 'No se pudo anular.'))
    }
  }

  const { anular: a } = acciones
  return (
    <View style={{ gap: space[3] }}>
      {acciones.pasarAPedido ? <Button label="Pasar a pedido" loading={convertir.isPending} onPress={aPedido} /> : null}
      {acciones.reabrir ? (
        <Button label="Reabrir" loading={reabrir.isPending} onPress={() => void reabrir.mutateAsync(h.id).catch((e) => avisar('No se pudo reabrir', mensajeDelServidor(e)))} />
      ) : null}
      {acciones.editar ? <Button label="Editar" variant="secundario" onPress={() => router.push(`/(tabs)/ventas/nueva?editar=${h.id}` as never)} /> : null}
      {a.visible ? <Button label="Anular" variant="peligroContornoNeutro" disabled={!a.habilitado} onPress={() => { setError(null); setHoja(true) }} /> : null}
      {a.visible && !a.habilitado && a.motivo ? <MotivoDeshabilitado>{a.motivo}</MotivoDeshabilitado> : null}
      <AnularVentaSheet
        visible={hoja}
        cargando={anular.isPending}
        error={error}
        onClose={() => setHoja(false)}
        onConfirmar={() => void confirmarAnular()}
      />
    </View>
  )
}

function Celda({ icono: Icono, label, onPress, principal, cargando, deshabilitado }: { icono: LucideIcon; label: string; onPress: () => void; principal?: boolean; cargando?: boolean; deshabilitado?: boolean }) {
  const c = useColors()
  return (
    <PressableFx
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!cargando, disabled: !!deshabilitado }}
      onPress={cargando || deshabilitado ? undefined : onPress}
      android_ripple={{ color: c.surfaceAlt }}
      style={{
        flex: principal ? 2 : 1, height: 64, borderRadius: radii.boton, alignItems: 'center', justifyContent: 'center', gap: 2,
        // Deshabilitada: la paleta del Button inactivo (relleno suave y texto `textSecondary`), no medio opaca: sigue legible en oscuro (MV-12).
        backgroundColor: deshabilitado ? c.surfaceAlt : principal ? c.primaryBg : c.surface,
      }}
    >
      <Icono size={20} color={deshabilitado ? c.textSecondary : principal ? c.primaryFg : c.text} />
      <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: deshabilitado ? c.textSecondary : principal ? c.primaryFg : c.text }}>{label}</Text>
    </PressableFx>
  )
}

interface BarraProps {
  venta: VentaDetalleDto
  acciones: Acciones
  /** `saldoPendiente > 0` del servidor: como la web, sin saldo no se ofrece cobrar. */
  conSaldo: boolean
  onCobrar: () => void
}

/** Barra de abajo (ResVentaDetalle): WhatsApp, PDF y Cobrar. El teléfono sin número válido deja WhatsApp sin enlace. */
export function BarraDeLaVenta({ venta, acciones, conSaldo, onCobrar }: BarraProps) {
  const c = useColors()
  const insetInferior = useInsetInferior()
  const h = venta.venta
  const [pdf, setPdf] = useState(false)
  const url = urlWhatsAppVenta(h.clienteTelefono, mensajeWhatsAppVenta({ tipoOperacion: h.tipoOperacion, id: h.id, codigoPedido: h.codigoPedido, codigoPresupuesto: h.codigoPresupuesto, total: formatImporte(h.totalAmount, { moneda: h.totalCurrency }) }))

  const compartir = async () => {
    setPdf(true)
    const nombre = `${tipoDeVenta(h).toUpperCase()}-${codigoDeVenta(h)}.pdf`
    let r = await sharePdf(getVentaPdfUrl(h.id), nombre)
    // Un servidor anterior no tiene el PDF comercial (404): se comparte la Nota de Entrega, como antes.
    if (!r.ok && r.status === 404) r = await sharePdf(getNotaEntregaUrl(h.id), nombre)
    setPdf(false)
    if (!r.ok) avisar('No se pudo compartir el PDF', r.message)
  }

  return (
    // Mismos márgenes laterales que el contenido (space[4]) y el margen de abajo del sistema, para que su línea no pise los botones.
    <View style={{ flexDirection: 'row', gap: space[2], paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[3] + insetInferior, backgroundColor: c.bg }}>
      <Celda icono={MessageCircle} label="WhatsApp" deshabilitado={!url} onPress={() => url && void Linking.openURL(url)} />
      <Celda icono={FileText} label="PDF" cargando={pdf} onPress={() => void compartir()} />
      {acciones.cobrar && conSaldo ? <Celda icono={CreditCard} label="Cobrar" principal onPress={onCobrar} /> : null}
    </View>
  )
}
