import React, { useState } from 'react'
import { Send } from 'lucide-react-native'
import { Button } from '@/core/ui/fw'
import { avisar } from '@/core/avisos/avisar'
import { sharePdf } from '@/features/pedidos/lib/sharePdf'
import { nombreArchivoPedido, sePuedeCompartirElPedido, urlPedidoCompra } from '../lib/pedidoPdf'

interface Props {
  compra: { id: string; numero?: number | null; estado?: unknown; eliminada?: boolean | null }
  variant?: 'primario' | 'secundario'
}

/**
 * "Compartir nota de pedido (PDF)": baja el PDF autenticado del pedido de la compra y abre el compartir del sistema
 * (`sharePdf`, el mismo mecanismo con que la venta comparte su PDF). Para mandárselo al proveedor por el medio que prefiera.
 */
export function BotonCompartirPedido({ compra, variant = 'secundario' }: Props) {
  const [compartiendo, setCompartiendo] = useState(false)
  if (!sePuedeCompartirElPedido(compra)) return null
  const compartir = async () => {
    setCompartiendo(true)
    const r = await sharePdf(urlPedidoCompra(compra.id), nombreArchivoPedido(compra))
    setCompartiendo(false)
    if (!r.ok && r.reason !== 'cancelled') avisar('No se pudo compartir el pedido', r.message)
  }
  return <Button label="Compartir nota de pedido (PDF)" icon={Send} variant={variant} loading={compartiendo} onPress={() => void compartir()} />
}
