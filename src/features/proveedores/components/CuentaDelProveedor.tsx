import React, { useState } from 'react'
import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { Share2 } from 'lucide-react-native'
import { space } from '@/libs/theme'
import { Button, formatImporte } from '@/core/ui/fw'
import { saldosEnPalabras, type SaldosDelSocio } from '@/features/socios/lib/saldo'
import { UltimosMovimientos } from '@/features/socios/components/UltimosMovimientos'
import { HojaEstadoDeCuenta } from '@/features/deudores/components/HojaEstadoDeCuenta'
import { usePuedeExportarEstadoDeCuenta } from '@/features/deudores/lib/permiso'

/**
 * Cómo se dice el saldo de un proveedor en el hero de saldo: con su palabra, el importe en positivo y en cero sin importe.
 * Con deuda en una cuenta y plata a favor en la otra van las dos, igual que en la lista: la deuda en la cifra y lo otro debajo.
 */
export function heroDeProveedor(saldos: SaldosDelSocio) {
  const [{ palabra, monto }, otro] = saldosEnPalabras(saldos, 'proveedor')
  if (monto === 0) return { saldo: 0, etiqueta: 'Saldo', cifra: palabra, accessibilityLabel: palabra }
  const dicho = `${palabra} ${formatImporte(monto)}`
  if (!otro) return { saldo: monto, etiqueta: palabra, accessibilityLabel: dicho }
  const meta = `${otro.palabra} ${formatImporte(otro.monto)}`
  return { saldo: monto, etiqueta: palabra, meta, accessibilityLabel: `${dicho}. ${meta}` }
}

/** Solapa Cuenta de la ficha del proveedor. Solo se monta si el servidor deja ver su cuenta corriente. */
export function CuentaDelProveedor({ id, razonSocial, cuentaId, cuentaNormalId }: { id: string; razonSocial: string; cuentaId?: string | null; cuentaNormalId?: string | null }) {
  const router = useRouter()
  const puedeExportar = usePuedeExportarEstadoDeCuenta()
  const [compartiendo, setCompartiendo] = useState(false)
  return (
    <View style={{ gap: space[3] }}>
      {puedeExportar ? <Button label="Mandar estado de cuenta" icon={Share2} variant="secundario" onPress={() => setCompartiendo(true)} /> : null}
      <UltimosMovimientos
        socioId={id}
        cuentas={{ cuentaId, cuentaNormalId }}
        enabled
        onVerTodos={() => router.push({ pathname: '/(tabs)/cuentas/[id]', params: { id } })}
      />
      {puedeExportar ? <HojaEstadoDeCuenta esProveedor socio={compartiendo ? { id, razonSocial } : null} onClose={() => setCompartiendo(false)} /> : null}
    </View>
  )
}
