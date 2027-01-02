import React, { useState } from 'react'
import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { Share2 } from 'lucide-react-native'
import { space } from '@/libs/theme'
import { Button, Notice } from '@/core/ui/fw'
import { Esqueletos, FILAS_CARGANDO } from '@/core/ui/estados'
import { conservaLoGuardado, mensajeDeConsulta } from '@/core/api/errores'
import { HojaEstadoDeCuenta } from '@/features/deudores/components/HojaEstadoDeCuenta'
import { usePuedeExportarEstadoDeCuenta } from '@/features/deudores/lib/permiso'
import type { useEstadoCuentaSocio } from '@/features/cuentas/api/queries'
import { UltimosMovimientos } from '@/features/socios/components/UltimosMovimientos'
import type { SocioDetailDto } from '@/libs/api-client/types'
import { AVISO_DEUDA_VENCIDA } from './CreditoDelCliente'
import { enPausaSinDatos } from '@/core/network/sinConexion'

/** Solapa Cuenta de la ficha. Solo se monta si el servidor deja ver la cuenta corriente. */
export function CuentaDelCliente({ cliente, cuenta }: { cliente: SocioDetailDto; cuenta: ReturnType<typeof useEstadoCuentaSocio> }) {
  const router = useRouter()
  const puedeExportar = usePuedeExportarEstadoDeCuenta()
  const [compartiendo, setCompartiendo] = useState(false)
  const estado = cuenta.data
  const vencida = estado?.tieneDeudaVencida === true && typeof estado.deudaVencida === 'number'
  // Si el servidor rechaza la cuenta se va todo lo suyo, incluidos los movimientos.
  const rechazada = !!cuenta.error && !conservaLoGuardado(cuenta.error, !!estado)
  const sinSenal = enPausaSinDatos(cuenta)
  return (
    <View style={{ gap: space[3] }}>
      {cuenta.isLoading ? <Esqueletos bloques={FILAS_CARGANDO} /> : null}
      {rechazada || sinSenal ? <Notice tone="peligro">{mensajeDeConsulta(cuenta, 'No se pudo cargar la cuenta.')}</Notice> : null}
      {vencida ? <Notice tone="advertencia">{AVISO_DEUDA_VENCIDA}</Notice> : null}
      {estado && puedeExportar ? <Button label="Mandar estado de cuenta" icon={Share2} variant="secundario" onPress={() => setCompartiendo(true)} /> : null}
      <UltimosMovimientos
        socioId={cliente.id}
        cuentas={{ cuentaId: cliente.cuentaId, cuentaNormalId: cliente.cuentaNormalId }}
        enabled={cliente.puedeVerCuentaCorriente && !rechazada}
        onVerTodos={() => router.push({ pathname: '/(tabs)/cuentas/[id]', params: { id: cliente.id } })}
      />
      <HojaEstadoDeCuenta socio={compartiendo ? { id: cliente.id, razonSocial: cliente.razonSocial } : null} onClose={() => setCompartiendo(false)} />
    </View>
  )
}
