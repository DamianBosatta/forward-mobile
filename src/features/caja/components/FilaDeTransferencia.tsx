import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, Field, Notice, StatusChip, formatImporte } from '@/core/ui/fw'
import { formatToLocalTime } from '@/core/utils/fecha'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useCancelarTransferenciaEfectivo, useRechazarTransferenciaEfectivo, useRecibirTransferenciaEfectivo, type TransferenciaEfectivo } from '../api/transferenciasEfectivo'
import { etiquetaDeCuenta, mensajeDeTransferencia, verboDelPaso, type PasoDeTransferencia } from '../lib/mensajes'

interface Props {
  transferencia: TransferenciaEfectivo
  /** La caja de la sesión es la del destino y puede resolver (MOD_PAGOS:Update): recibe o rechaza. */
  esDestino: boolean
  /** La caja de la sesión es la del origen y puede resolver: cancela. */
  esOrigen: boolean
}

const LARGO_MOTIVO = 500

/** Una transferencia de efectivo: origen → destino y monto; en tránsito con sus acciones, resuelta con quién y por qué. */
export function FilaDeTransferencia({ transferencia: t, esDestino, esOrigen }: Props) {
  const c = useColors()
  const recibir = useRecibirTransferenciaEfectivo()
  const rechazar = useRechazarTransferenciaEfectivo()
  const cancelar = useCancelarTransferenciaEfectivo()
  const [rechazando, setRechazando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [faltaMotivo, setFaltaMotivo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const miUsuarioId = useAuthStore((s) => s.user?.id)
  const enTransito = t.estado === 'EnTransito'
  /** Quien envió no la recibe, ni siquiera siendo admin (el servidor responde TransferenciaEfectivoMismoUsuario): puede rechazarla o cancelarla. */
  const laEnvieYo = !!miUsuarioId && t.enviadaPorUsuarioId === miUsuarioId
  const ocupado = recibir.isPending || rechazar.isPending || cancelar.isPending

  const paso = async (accion: () => Promise<unknown>, cual: PasoDeTransferencia) => {
    setError(null)
    try {
      await accion()
    } catch (e) {
      setError(mensajeDeTransferencia(e, cual))
    }
  }
  const onRechazar = () => {
    if (!motivo.trim()) {
      setFaltaMotivo(true)
      return
    }
    void paso(() => rechazar.mutateAsync({ transferenciaId: t.id, motivo: motivo.trim() }), 'rechazar')
  }

  return (
    <View testID={`transferencia-${t.id}`} style={{ gap: space[2], padding: space[4], borderRadius: radii.tarjetaGrande, backgroundColor: c.surface }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space[2] }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text, flex: 1 }}>{`${t.depositoOrigenNombre ?? 'Depósito'} → ${t.depositoDestinoNombre ?? 'Depósito'}`}</Text>
        <Text style={{ ...typeScale.cuerpoDestacado, ...importe, color: c.text }}>{formatImporte(t.montoAmount)}</Text>
      </View>
      <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
        {`${etiquetaDeCuenta(t.cuenta)} · Envió ${t.enviadaPorNombre ?? 'un usuario'} el ${formatToLocalTime(t.enviadaEn)}`}
      </Text>
      {enTransito ? (
        <View style={{ flexDirection: 'row' }}>
          <StatusChip estado="porAutorizar" label="En tránsito" />
        </View>
      ) : (
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
          {`${verboDelPaso(t.estado)} ${t.resueltaPorNombre ?? 'un usuario'}${t.resueltaEn ? ` el ${formatToLocalTime(t.resueltaEn)}` : ''}`}
        </Text>
      )}
      {t.nota ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`Nota: ${t.nota}`}</Text> : null}
      {t.motivoRechazo ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`Motivo: ${t.motivoRechazo}`}</Text> : null}

      {enTransito && esDestino && rechazando ? (
        <Field
          label="Motivo del rechazo"
          labelSuffix="obligatorio"
          value={motivo}
          maxLength={LARGO_MOTIVO}
          error={faltaMotivo ? 'Contá por qué lo rechazás.' : undefined}
          onChangeText={(v) => {
            setMotivo(v)
            setFaltaMotivo(false)
          }}
        />
      ) : null}
      {error ? <Notice tone="peligro">{error}</Notice> : null}

      {enTransito && esDestino ? (
        rechazando ? (
          <View style={{ gap: space[2] }}>
            <Button label="Confirmar rechazo" variant="peligro" loading={rechazar.isPending} disabled={ocupado} onPress={onRechazar} />
            <Button label="Volver" variant="secundario" disabled={ocupado} onPress={() => setRechazando(false)} />
          </View>
        ) : (
          <View style={{ gap: space[2] }}>
            {laEnvieYo ? null : <Button label="Recibir" loading={recibir.isPending} disabled={ocupado} onPress={() => void paso(() => recibir.mutateAsync(t.id), 'recibir')} />}
            <Button label="Rechazar" variant="secundario" disabled={ocupado} onPress={() => setRechazando(true)} />
          </View>
        )
      ) : null}
      {enTransito && esOrigen ? (
        <Button label="Cancelar envío" variant="secundario" loading={cancelar.isPending} disabled={ocupado} onPress={() => void paso(() => cancelar.mutateAsync(t.id), 'cancelar')} />
      ) : null}
    </View>
  )
}
