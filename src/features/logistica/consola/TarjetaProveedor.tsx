import React, { useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { Check, Truck } from 'lucide-react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, StatusChip, formatImporte } from '@/core/ui/fw'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { esperaDeshacer, hayReporteEsperando, leerCola, useSaleDetras } from '@/features/logistica/cola'
import {
  PARADA_PROVEEDOR_HECHA, PARADA_PROVEEDOR_NO_HECHA, PARADA_PROVEEDOR_PENDIENTE,
  claveParadaProveedorHecha, montoAPagar, tareaDeProveedor, type ParadaProveedor,
} from './paradaProveedor'
import { LlegasteA } from './LlegasteA'
import { useMarcarParadaProveedorHecha } from './useMarcarParadaProveedorHecha'

interface Props {
  hojaDeRutaId: string
  parada: ParadaProveedor
  numero: number
  /** Only the driver of the trip marks it, and only once the trip is on its way. */
  puedeMarcar: boolean
  /** "Deshacer" of "Llegaste HH:MM" (marked from the arrival notice). */
  onDeshacerLlegada?: (paradaId: string) => void
}

/**
 * A supplier stop inside the route (T13/S20): same position and numbering as the client stops, with its own look
 * (truck icon, "Proveedor" chip). "Pagar" shows the typed amount as a reminder: the app registers no payment.
 * "Hecha" sends one key per stop and ignores a second tap while it is in flight.
 * What the stop has waiting in the queue goes out first. "Hecha" itself is never queued: if a "Deshacer" of the arrival
 * cannot go out, it is not sent (the server would ignore that undo afterwards) and the driver taps again. An arrival
 * does not stop it: the server takes it late. Neither does a report of another stop: the undo may wait behind it for long.
 */
export function TarjetaProveedor({ hojaDeRutaId, parada, numero, puedeMarcar, onDeshacerLlegada }: Props) {
  const c = useColors()
  const marcar = useMarcarParadaProveedorHecha()
  const usuarioId = useAuthStore((s) => s.user?.id) ?? ''
  const { ordenando, vaDetras } = useSaleDetras(usuarioId)
  const ocupada = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const monto = montoAPagar(parada)
  const tarea = tareaDeProveedor(parada)
  const detalle = [parada.textoTarea?.trim(), parada.ventanaHasta ? `hasta ${parada.ventanaHasta.slice(0, 5)}` : null].filter(Boolean).join(' · ')
  const pendiente = parada.estado === PARADA_PROVEEDOR_PENDIENTE

  const alHecha = async () => {
    if (ocupada.current) return
    ocupada.current = true
    setError(null)
    try {
      const detras = await vaDetras(parada.id)
      const cola = leerCola(usuarioId)
      if (detras && !hayReporteEsperando(cola) && esperaDeshacer(cola, parada.id)) {
        setError('Falta enviar el "Deshacer" de la llegada a esta parada. Tocá Hecha de nuevo en un rato.')
        return
      }
      await marcar.mutateAsync({ hojaDeRutaId, paradaProveedorId: parada.id, cuerpo: { claveIdempotencia: claveParadaProveedorHecha(parada.id) } })
    } catch (e) {
      setError(mensajeDelServidor(e, 'No se pudo marcar la parada como hecha.'))
    } finally {
      ocupada.current = false
    }
  }

  return (
    <View
      accessibilityLabel={`Parada ${numero} de proveedor: ${parada.proveedorNombre}, ${tarea}`}
      style={{ gap: space[2], padding: space[4], backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: radii.fila }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <Truck size={24} color={c.brandInk} strokeWidth={2} />
        <View style={{ flex: 1, gap: space[1] }}>
          <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{`${numero} · ${parada.proveedorNombre}`}</Text>
          {parada.direccion ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{parada.direccion}</Text> : null}
        </View>
        {parada.estado === PARADA_PROVEEDOR_HECHA ? <StatusChip estado="entregado" label="Hecha" /> : null}
        {parada.estado === PARADA_PROVEEDOR_NO_HECHA ? <StatusChip estado="porAutorizar" label="No hecha" /> : null}
        {pendiente ? <StatusChip estado="pendiente" label="Proveedor" /> : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[2] }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text, flex: 1 }}>{tarea}</Text>
        {monto != null ? <Text style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{formatImporte(monto)}</Text> : null}
      </View>
      {detalle ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{detalle}</Text> : null}
      {monto != null && pendiente ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Recordatorio: el pago no se registra desde acá.</Text> : null}
      {parada.estado === PARADA_PROVEEDOR_NO_HECHA && parada.motivo ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{parada.motivo}</Text> : null}
      {pendiente ? <LlegasteA llegada={parada.llegadaMarcadaEn} onDeshacer={onDeshacerLlegada && (() => onDeshacerLlegada(parada.id))} /> : null}
      {error ? <Text accessibilityRole="alert" style={{ ...typeScale.secundario, color: c.danger }}>{error}</Text> : null}
      {pendiente && puedeMarcar ? (
        <Button
          label="Hecha"
          icon={Check}
          accessibilityLabel={`Marcar como hecha: ${tarea} en ${parada.proveedorNombre}`}
          loading={ordenando || marcar.isPending}
          onPress={alHecha}
        />
      ) : null}
    </View>
  )
}
