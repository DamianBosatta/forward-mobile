import React, { useState } from 'react'
import { View } from 'react-native'
import { space } from '@/libs/theme'
import { Button, Field, Notice } from '@/core/ui/fw'
import { ElegirChip } from '@/features/cuentas/components/ElegirChip'
import { leerNumero } from '@/core/utils/numero'
import { mensajeDeEscala } from '@/libs/reglas/dinero'
import { useDestinosTransferenciaEfectivo, useEnviarTransferenciaEfectivo, type CuentaDeEfectivo } from '../api/transferenciasEfectivo'
import { mensajeDeConsulta } from '@/core/api/errores'
import { enPausaSinDatos } from '@/core/network/sinConexion'
import { CUENTAS_DE_EFECTIVO, mensajeDeTransferencia } from '../lib/mensajes'

interface Props {
  /** La caja ABIERTA del depósito de la sesión: de ahí sale la plata. */
  cajaId: string
  depositoOrigenId: string | null
}

const LARGO_NOTA = 500

/** Enviar efectivo de la caja abierta a otro depósito: destino, cuenta, monto y nota. Queda en tránsito hasta que lo reciban. */
export function EnviarEfectivo({ cajaId, depositoOrigenId }: Props) {
  const destinos = useDestinosTransferenciaEfectivo()
  const enviar = useEnviarTransferenciaEfectivo()
  const [destinoId, setDestinoId] = useState<string | null>(null)
  const [cuenta, setCuenta] = useState<CuentaDeEfectivo | null>(null)
  const [monto, setMonto] = useState('')
  const [nota, setNota] = useState('')
  const [aviso, setAviso] = useState<{ tono: 'exito' | 'peligro'; texto: string } | null>(null)

  const opciones = (destinos.data ?? []).flatMap((d) => (d.id && d.id !== depositoOrigenId ? [{ id: d.id, label: d.nombre ?? 'Depósito' }] : []))

  const onEnviar = async () => {
    if (enviar.isPending) return
    const n = leerNumero(monto)
    const escala = n === null ? null : mensajeDeEscala(n, 'El monto')
    const falta = !destinoId ? 'Elegí a qué depósito va el efectivo.' : !cuenta ? 'Elegí de qué cuenta de efectivo sale.' : n === null || n <= 0 ? 'Ingresá un monto mayor a cero.' : escala ? `${escala}.` : null
    if (falta || !destinoId || !cuenta || n === null) {
      setAviso(falta ? { tono: 'peligro', texto: falta } : null)
      return
    }
    try {
      await enviar.mutateAsync({ cajaId, depositoDestinoId: destinoId, cuenta, monto: n, moneda: 'ARS', nota: nota.trim() || undefined })
      setAviso({ tono: 'exito', texto: 'Efectivo enviado. Queda en tránsito hasta que el otro depósito lo reciba.' })
      setDestinoId(null)
      setCuenta(null)
      setMonto('')
      setNota('')
    } catch (e) {
      setAviso({ tono: 'peligro', texto: mensajeDeTransferencia(e, 'enviar') })
    }
  }

  return (
    <View style={{ gap: space[3] }} accessibilityLabel="Enviar efectivo a otro depósito">
      {destinos.isError ? <Notice tone="peligro">No se pudieron cargar los depósitos. Tirá para actualizar e intentá de nuevo.</Notice> : null}
      {enPausaSinDatos(destinos) ? <Notice tone="peligro">{mensajeDeConsulta(destinos, '')}</Notice> : null}
      <ElegirChip titulo="Depósito de destino" tituloVisible opciones={opciones} valor={destinoId} onCambio={setDestinoId} conTilde />
      <ElegirChip titulo="Cuenta de efectivo" tituloVisible opciones={CUENTAS_DE_EFECTIVO.map((x) => ({ id: x.valor, label: x.etiqueta }))} valor={cuenta} onCambio={(id) => setCuenta(id as CuentaDeEfectivo)} conTilde />
      <Field label="Monto" prefijo="$" alignRight keyboardType="decimal-pad" placeholder="0,00" value={monto} onChangeText={setMonto} />
      <Field label="Nota" placeholder="Detalle (opcional)" maxLength={LARGO_NOTA} value={nota} onChangeText={setNota} />
      {aviso ? <Notice tone={aviso.tono}>{aviso.texto}</Notice> : null}
      <Button label="Enviar efectivo" loading={enviar.isPending} disabled={enviar.isPending} onPress={() => void onEnviar()} />
    </View>
  )
}
