import React, { useState } from 'react'
import { useRoute, useRouter } from 'expo-router'
import { idDeRuta, opcionDeRuta, useParametrosDeRuta } from '@/core/navigation/parametrosDeRuta'
import { useIsFocused } from "expo-router/react-navigation"
import { VentaNuevaPantalla, type AbrirVenta } from '@/features/venta-nueva/components/VentaNuevaPantalla'

type Params = { borrador?: string; tipo?: string; editar?: string; duplicar?: string; clienteId?: string }
const PARAMETROS = { borrador: idDeRuta, tipo: opcionDeRuta(['Pedido', 'Presupuesto']), editar: idDeRuta, duplicar: idDeRuta, clienteId: idDeRuta }

/**
 * `?borrador=<id>&tipo=…` retoma un borrador; `?editar=<id>` edita una venta; `?duplicar=<id>` parte de una.
 * `?clienteId=<id>` (Vender de nuevo, Buscar, la ficha del cliente) empieza una venta nueva ya con ese cliente.
 */
export function abrirDesdeParams(p: Params): AbrirVenta | undefined {
  if (p.borrador) return { modo: 'retomar', ventaId: p.borrador, tipo: p.tipo === 'Presupuesto' ? 'Presupuesto' : 'Pedido' }
  if (p.editar) return { modo: 'editar', ventaId: p.editar }
  if (p.duplicar) return { modo: 'duplicar', ventaId: p.duplicar }
  return undefined
}

/**
 * Venta nueva: la única venta, para todos. La pantalla vive en el drawer y no se desmonta sola: cada venta
 * (otros parámetros, o una grabada) se monta de cero con `key`, así no queda la anterior en Revisar ni su clave
 * de idempotencia. Al terminar también se vacían los parámetros, para que "Nueva venta" no reabra un duplicado.
 */
export default function NuevaVentaRoute() {
  const params: Params = useParametrosDeRuta(PARAMETROS)
  const router = useRouter()
  // Cada navegación trae otro objeto de parámetros, aunque pida lo mismo: así se distingue un pedido nuevo.
  const pedido = useRoute().params
  const [vez, setVez] = useState(0)
  // El atrás de Android solo retrocede un paso de la venta mientras esta pantalla es la que se ve (vive en el drawer).
  const activa = useIsFocused()
  const alTerminar = () => {
    setVez((v) => v + 1)
    router.setParams({ borrador: undefined, tipo: undefined, editar: undefined, duplicar: undefined, clienteId: undefined })
  }
  const clave = `${vez}:${params.borrador ?? ''}:${params.editar ?? ''}:${params.duplicar ?? ''}:${params.clienteId ?? ''}`
  return (
    <VentaNuevaPantalla key={clave} abrir={abrirDesdeParams(params)} clienteId={params.clienteId} pedido={pedido} alTerminar={alTerminar} activa={activa} />
  )
}
