import React from 'react'
import { ScrollView, Text, View } from 'react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { FormContainer, Notice, TopBar, useInsetInferior, useMenuLeading } from '@/core/ui/fw'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { Esqueletos } from '@/core/ui/estados/Esqueletos'
import { usePermissions } from '@/core/auth/RequirePermission'
import { useDepositoParaRegistrar } from '@/features/deposito-sesion'
import { useCajaActiva } from '@/libs/api-client/finanzas'
import { useTransferenciasEfectivo } from '../api/transferenciasEfectivo'
import { mensajeDeConsulta, mensajeDeError } from '@/core/api/errores'
import { ErrorDeConsulta } from '@/core/ui/estados/EstadoDeConsulta'
import { enPausaSinDatos } from '@/core/network/sinConexion'
import { EnviarEfectivo } from './EnviarEfectivo'
import { FilaDeTransferencia } from './FilaDeTransferencia'

const RESUELTAS_VISIBLES = 5

/**
 * Efectivo entre las cajas de dos depósitos (planilla 20-12, S6): la plata sale de la caja abierta del depósito de la sesión
 * y queda en tránsito hasta que la caja del destino la recibe. Quien envía puede cancelar y quien recibe puede rechazar con
 * motivo; en los dos casos vuelve al origen. Cada botón pide lo mismo que su endpoint: CAP_OPERAR_CAJA más MOD_PAGOS:Create
 * para enviar y MOD_PAGOS:Update para recibir, rechazar o cancelar.
 */
export function EfectivoEntreCajas() {
  const c = useColors()
  const menu = useMenuLeading()
  const inset = useInsetInferior()
  const { hasCapability, canDo } = usePermissions()
  const operaCaja = hasCapability('CAP_OPERAR_CAJA')
  const puedeEnviar = canDo('MOD_PAGOS', 'create')
  const puedeResolver = canDo('MOD_PAGOS', 'update')
  const deposito = useDepositoParaRegistrar()
  const caja = useCajaActiva(deposito, { enabled: operaCaja })
  const transferencias = useTransferenciasEfectivo(operaCaja)

  const barra = <TopBar title="Efectivo entre cajas" leading={menu} />
  // Sin CAP_OPERAR_CAJA los endpoints responden 403: no se pide nada.
  if (!operaCaja) {
    return <View style={{ flex: 1, backgroundColor: c.bg }}>{barra}<EstadoDePantalla tipo="sinPermiso" titulo="No podés operar la caja" /></View>
  }

  const todas = transferencias.data ?? []
  const enTransito = todas.filter((t) => t.estado === 'EnTransito')
  const resueltas = todas.filter((t) => t.estado !== 'EnTransito').slice(0, RESUELTAS_VISIBLES)
  const cajaAbierta = caja.data?.abierta ? caja.data : null

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {barra}
      <ScrollView contentContainerStyle={{ padding: space[4], paddingBottom: space[4] + inset }} keyboardShouldPersistTaps="handled">
        <FormContainer style={{ gap: space[4] }}>
          {puedeEnviar ? (
            cajaAbierta ? (
              <EnviarEfectivo cajaId={cajaAbierta.id} depositoOrigenId={cajaAbierta.depositoId ?? deposito} />
            ) : caja.isLoading ? (
              <Esqueletos bloques={[{ alto: 76 }]} />
            ) : enPausaSinDatos(caja) ? (
              <Notice tone="peligro">{mensajeDeConsulta(caja, '')}</Notice>
            ) : (
              <Notice tone="info">Abrí la caja de tu depósito para enviar efectivo a otro.</Notice>
            )
          ) : null}

          <Text accessibilityRole="header" style={{ ...typeScale.cuerpoDestacado, color: c.text }}>En tránsito</Text>
          {transferencias.isLoading ? (
            <Esqueletos bloques={[{ alto: 96 }, { alto: 96 }]} />
          ) : transferencias.isError || enPausaSinDatos(transferencias) ? (
            <ErrorDeConsulta
              error={transferencias.error}
              sinConexion={enPausaSinDatos(transferencias)}
              titulo="No se pudo cargar el efectivo en tránsito"
              texto={mensajeDeError(transferencias.error, 'No se pudo cargar el efectivo en tránsito.')}
              onReintentar={() => void transferencias.refetch()}
            />
          ) : enTransito.length === 0 ? (
            <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>No hay efectivo en tránsito desde ni hacia tu depósito.</Text>
          ) : (
            <View style={{ gap: space[2] }}>
              {enTransito.map((t) => (
                <FilaDeTransferencia key={t.id} transferencia={t} esDestino={puedeResolver && t.depositoDestinoId === deposito} esOrigen={puedeResolver && t.depositoOrigenId === deposito} />
              ))}
            </View>
          )}

          {resueltas.length > 0 ? (
            <View style={{ gap: space[2] }}>
              <Text accessibilityRole="header" style={{ ...typeScale.cuerpoDestacado, color: c.text }}>Últimas resueltas</Text>
              {resueltas.map((t) => (
                <FilaDeTransferencia key={t.id} transferencia={t} esDestino={false} esOrigen={false} />
              ))}
            </View>
          ) : null}
        </FormContainer>
      </ScrollView>
    </View>
  )
}
