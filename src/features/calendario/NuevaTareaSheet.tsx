import { mensajeDeConsulta } from '@/core/api/errores'
import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { BottomSheet, Button, Field, Notice, Segmented, pesoSemibold } from '@/core/ui/fw'
import { useCrearEvento } from '@/libs/api-client/calendario'
import { useDepositos } from '@/libs/api-client/depositos'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useDepositoParaRegistrar, useDepositoPropio, useDepositoPropioNombre } from '@/features/deposito-sesion/hooks/useDepositoDeSesion'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { SelectorDia } from './SelectorDia'
import { Cuerpo } from './Cuerpo'
import { ElegirCliente, FilaElegible } from './ElegirCliente'
import { useUsuariosOpciones } from './api'
import { MAX_DESCRIPCION, MAX_TITULO } from './presentacion'
import { TIPOS_DE_TAREA, aSolicitudDeTarea, pideCliente, puedeAsignarTareas, sePuedeRepetir, tareaVacia, validarTarea, type ErroresTarea, type FormularioTarea, type RepeticionTarea } from './tarea'
import { enPausaSinDatos } from '@/core/network/sinConexion'

interface Props {
  /** Día propuesto (YYYY-MM-DD). */
  fecha: string
  onCerrar: () => void
  onCreado: (fecha: string) => void
}

const REPETICIONES: { value: RepeticionTarea; label: string }[] = [
  { value: 'NoSeRepite', label: 'Una vez' },
  { value: 'Semanal', label: 'Todas las semanas' },
  { value: 'Mensual', label: 'Todos los meses' },
  { value: 'Anual', label: 'Todos los años' },
]

function FraseDeQuienVe({ nombre }: { nombre: string | null | undefined }) {
  const c = useColors()
  return <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`Se registra en ${nombre ?? 'tu depósito'} y la ve todo su equipo.`}</Text>
}

/** Aparte para que solo pida la lista de depósitos (MOD_STOCK) quien registra en uno que no es el suyo. */
function DeOtroDeposito({ depositoId }: { depositoId: string }) {
  const depositos = useDepositos()
  return <FraseDeQuienVe nombre={depositos.data?.find((d) => d.id === depositoId)?.nombre} />
}

/** Nombra el depósito en el que se registra la tarea; el nombre del perfil solo vale si es ese. */
function QuienVeLaTarea({ depositoId }: { depositoId: string }) {
  const propio = useDepositoPropio()
  const nombrePropio = useDepositoPropioNombre()
  return depositoId === propio ? <FraseDeQuienVe nombre={nombrePropio} /> : <DeOtroDeposito depositoId={depositoId} />
}

/** A quién se le encarga. Solo se ofrece con CAP_ASIGNAR_TAREAS (el servidor decide igual: 403 `TareaSinPermiso`). */
function ElegirAsignado({ valor, onCambiar }: { valor: string; onCambiar: (id: string) => void }) {
  const c = useColors()
  const u = useUsuariosOpciones(true)
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Asignar a" style={{ gap: space[2] }}>
      <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>Asignar a</Text>
      <FilaElegible texto="A mí" activo={valor === ''} rol="radio" onPress={() => onCambiar('')} />
      {(u.data ?? []).map((p) => (
        <FilaElegible key={p.id} texto={p.nombre} activo={valor === p.id} rol="radio" onPress={() => onCambiar(p.id)} />
      ))}
      {u.isError ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>No pudimos cargar las personas. La tarea queda para vos.</Text> : null}
      {enPausaSinDatos(u) ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{mensajeDeConsulta(u, '')}</Text> : null}
    </View>
  )
}

/**
 * Tarea nueva, como la web: general, entrega pendiente o cobro pendiente. Una tarea solo se guarda y se muestra: no mueve
 * plata, stock ni pedidos. Se registra en el depósito de la sesión.
 */
export function NuevaTareaSheet({ fecha: inicial, onCerrar, onCreado }: Props) {
  const c = useColors()
  const crear = useCrearEvento()
  const deposito = useDepositoParaRegistrar()
  const puedeAsignar = puedeAsignarTareas(useAuthStore((s) => s.user?.permissions))
  const [form, setForm] = useState<FormularioTarea>(() => tareaVacia(inicial))
  const [errores, setErrores] = useState<ErroresTarea>({})
  const [error, setError] = useState<string | null>(null)
  const cambiar = (parche: Partial<FormularioTarea>) => setForm((prev) => ({ ...prev, ...parche }))
  const tipo = form.tipoTarea

  const guardar = async () => {
    const encontrados = validarTarea(form)
    setErrores(encontrados)
    if (Object.keys(encontrados).length > 0) return
    setError(null)
    try {
      await crear.mutateAsync(aSolicitudDeTarea(form, deposito))
      onCreado(form.fecha)
    } catch (e) {
      setError(mensajeDelServidor(e, 'No se pudo guardar la tarea.'))
    }
  }

  return (
    <BottomSheet visible onClose={onCerrar} accessibilityLabel="Nueva tarea">
      <Cuerpo
        cabecera={
          <>
            <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>Nueva tarea</Text>
            <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Algo para hacer: una tarea suelta, una entrega o un cobro pendiente.</Text>
          </>
        }
        pie={
          <>
            {error ? <Notice tone="peligro">{error}</Notice> : null}
            <Button label="Guardar tarea" loading={crear.isPending} onPress={guardar} />
          </>
        }
      >
      <Segmented<FormularioTarea['tipoTarea']>
        accessibilityLabel="Tipo de tarea"
        value={tipo}
        onChange={(t) => cambiar({ tipoTarea: t, repeticion: sePuedeRepetir(t) ? form.repeticion : 'NoSeRepite' })}
        options={TIPOS_DE_TAREA}
      />
      {pideCliente(tipo) ? (
        <ElegirCliente valor={form.cliente} error={errores.cliente} onCambiar={(cliente) => cambiar({ cliente })} />
      ) : (
        <Field label="Título" value={form.titulo} onChangeText={(titulo) => cambiar({ titulo })} maxLength={MAX_TITULO} placeholder="Ej.: Contar los bultos de la entrada" error={errores.titulo} />
      )}
      <SelectorDia fecha={form.fecha} onCambiar={(fecha) => cambiar({ fecha })} />
      {tipo === 'CobroPendiente' ? (
        <Field label="Monto a cobrar (opcional)" prefijo="$" alignRight keyboardType="decimal-pad" placeholder="0,00" value={form.monto} onChangeText={(monto) => cambiar({ monto })} error={errores.monto} />
      ) : null}
      {sePuedeRepetir(tipo) ? (
        <>
          <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>Se repite</Text>
          <Segmented<RepeticionTarea> accessibilityLabel="Se repite" value={form.repeticion} onChange={(repeticion) => cambiar({ repeticion })} options={REPETICIONES} />
        </>
      ) : null}
      {puedeAsignar ? <ElegirAsignado valor={form.asignadoId} onCambiar={(asignadoId) => cambiar({ asignadoId })} /> : null}
      <Field label="Detalle (opcional)" value={form.detalle} onChangeText={(detalle) => cambiar({ detalle })} maxLength={MAX_DESCRIPCION} />
      <QuienVeLaTarea depositoId={deposito} />
      </Cuerpo>
    </BottomSheet>
  )
}
