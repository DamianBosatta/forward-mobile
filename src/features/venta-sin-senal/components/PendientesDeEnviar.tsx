import React from 'react'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { space, typeScale, useColors } from '@/libs/theme'
import { avisar } from '@/core/avisos/avisar'
import { Button, Notice } from '@/core/ui/fw'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useNetworkStatus } from '@/core/utils/useNetworkStatus'
import { agrupar, refrescarTrasEnviar, useColaDelUsuario } from '../hooks/useVentasSinSenal'
import { useHoraDelCatalogo } from '../hooks/useHoraDelCatalogo'
import { useAvisosDeCola } from '../hooks/useAvisosDeCola'
import { textoDeLineaCambiada } from '../lib/cambiosEnCola'
import { detenidaPorTope, quitarDeCola, reintentarVenta, type VentaEnCola } from '../lib/cola'
import { enviarPendientes } from '../lib/enviar'
import { VentasSinSenalLista } from './VentasSinSenalLista'

/**
 * V9: bloque "Pendientes de enviar" al tope de Ventas. Solo aparece si la cola del usuario logueado tiene ventas
 * esperando o para revisar; con el bloque a la vista, las ya enviadas se ven agrupadas debajo.
 * Solo lee: el envío lo hace EnvioVentasSinSenal (montado una vez en la app).
 */
export function PendientesDeEnviar() {
  const items = useColaDelUsuario()
  const { esperando, paraRevisar } = agrupar(items)
  return esperando.length + paraRevisar.length === 0 ? null : <Bloque items={items} />
}

/** Retoma las detenidas por el tope de intentos (desde su fase, con su clave) y manda todo lo que espera. */
function enviarAhora(usuarioId: string, items: VentaEnCola[], queryClient: QueryClient) {
  items.filter(detenidaPorTope).forEach((v) => reintentarVenta(usuarioId, v.clave))
  void enviarPendientes(usuarioId).then((r) => {
    // Si el usuario cambió mientras salía, no se toca nada: igual que el envío automático.
    if (useAuthStore.getState().user?.id === usuarioId) refrescarTrasEnviar(queryClient, r)
  })
}

/** Descartar pide confirmación: la venta se borra solo de este teléfono; si el servidor no la tiene, no queda registrada. */
function confirmarDescarte(usuarioId: string, v: VentaEnCola) {
  avisar(
    '¿Descartar esta venta?',
    'Se borra solo de este teléfono. Si el servidor no la tiene, no queda registrada: avisale a la oficina.',
    [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => quitarDeCola(usuarioId, v.clave) },
    ],
  )
}

function Bloque({ items }: { items: VentaEnCola[] }) {
  const c = useColors()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { isConnected } = useNetworkStatus({ desconocidoCuentaComoSinRed: false })
  const horaCatalogo = useHoraDelCatalogo()
  const cambiadas = useAvisosDeCola(items)
  const usuarioId = useAuthStore((st) => st.user?.id)
  const sinSenal = isConnected === false
  const { esperando, paraRevisar } = agrupar(items)
  const porEnviar = esperando.length + paraRevisar.length

  // Enviada, en Borradores, o su borrador ya era otra venta: existe en el servidor. Las rechazadas no tienen a dónde ir.
  const abrir = (v: VentaEnCola) => {
    if (v.estado.tipo !== 'esperando' && v.estado.ventaId) router.push(`/(tabs)/ventas/${v.estado.ventaId}` as never)
  }
  return (
    // Sin margen propio: va en el encabezado de la lista, que ya pone los costados y la separación con los filtros.
    <View style={{ gap: space[2] }}>
      <Text accessibilityRole="header" style={[typeScale.titulo, { color: c.text }]}>{`Pendientes de enviar (${porEnviar})`}</Text>
      {cambiadas.map((l) => <Notice key={`${l.clave}:${l.productoId}`} tone="advertencia" title="Cambió el stock:">{textoDeLineaCambiada(l)}</Notice>)}
      <VentasSinSenalLista items={items} sinSenal={sinSenal} horaCatalogo={horaCatalogo} onAbrir={abrir} onDescartar={usuarioId ? (v) => confirmarDescarte(usuarioId, v) : undefined} />
      {porEnviar > 0 && usuarioId ? (
        <Button variant="secundario" label={sinSenal ? 'Enviar ahora (sin señal)' : 'Enviar ahora'} disabled={sinSenal} onPress={() => enviarAhora(usuarioId, items, queryClient)} />
      ) : null}
    </View>
  )
}
