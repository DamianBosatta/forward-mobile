import React, { memo } from 'react'
import { ClienteCard } from './ClienteCard'

type Cliente = React.ComponentProps<typeof ClienteCard>['cliente']
type PropsFilaCliente = Omit<React.ComponentProps<typeof ClienteCard>, 'onPress' | 'onMenu' | 'onSinTelefono'> & {
  onAbrir: (id: string) => void
  onMenu?: (cliente: Cliente) => void
  onSinTelefono?: (cliente: Cliente) => void
}

/** Fila memoizada de las listas de clientes: no se vuelve a pintar mientras el cliente, su posición y `onAbrir` no cambien. */
export const FilaCliente = memo(function FilaCliente({ onAbrir, onMenu, onSinTelefono, ...tarjeta }: PropsFilaCliente) {
  return (
    <ClienteCard
      {...tarjeta}
      onPress={() => onAbrir(tarjeta.cliente.id)}
      onMenu={onMenu && (() => onMenu(tarjeta.cliente))}
      onSinTelefono={onSinTelefono && (() => onSinTelefono(tarjeta.cliente))}
    />
  )
})
