import React, { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { BottomSheet, Button, Field, Notice, Segmented, pesoSemibold } from '@/core/ui/fw'
import { useCrearEvento } from '@/libs/api-client/calendario'
import { useSocios } from '@/libs/api-client/socios'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useDepositoParaRegistrar, useDepositoPropioNombre } from '@/features/deposito-sesion/hooks/useDepositoDeSesion'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { SelectorDia } from './SelectorDia'
import { Cuerpo } from './EventoSheet'
import { useUsuariosOpciones } from './api'
import { MAX_DESCRIPCION, MAX_TITULO } from './presentacion'
import { TIPOS_DE_TAREA, aSolicitudDeTarea, pideCliente, puedeAsignarTareas, sePuedeRepetir, tareaVacia, validarTarea, type ErroresTarea, type FormularioTarea, type RepeticionTarea } from './tarea'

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

/** Fila elegible con tilde (cliente, persona, repetición): 48 pt, el elegido en marca y con tilde, nunca solo color. */
function FilaElegible({ texto, detalle, activo, onPress, rol }: { texto: string; detalle?: string; activo: boolean; onPress: () => void; rol: 'radio' | 'button' }) {
  const c = useColors()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={rol}
      accessibilityLabel={detalle ? `${texto}, ${detalle}` : texto}
      accessibilityState={{ checked: activo }}
      android_ripple={{ color: c.surface2 }}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], paddingVertical: space[2], borderRadius: radii.campo, borderWidth: activo ? 2 : 1, borderColor: activo ? c.brand : c.borderStrong, backgroundColor: activo ? c.brandSoft : c.surface }}
    >
      {activo ? <Check size={18} color={c.brandInk} strokeWidth={2.5} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: activo ? c.brandInk : c.text }}>{texto}</Text>
        {detalle ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{detalle}</Text> : null}
      </View>
    </Pressable>
  )
}

/** Cliente de una entrega o un cobro: se muestra por su dirección (el punto de entrega) y la razón social va debajo. */
function ElegirCliente({ valor, error, onCambiar }: { valor: FormularioTarea['cliente']; error?: string; onCambiar: (c: FormularioTarea['cliente']) => void }) {
  const c = useColors()
  const [busqueda, setBusqueda] = useState('')
  const buscando = busqueda.trim().length > 0
  const q = useSocios({ tipo: 1, activo: true, pageSize: 20, search: buscando ? busqueda.trim() : undefined }, { enabled: valor === null })
  const items = q.data?.items ?? []

  if (valor) {
    return (
      <View style={{ gap: space[2] }}>
        <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>Cliente</Text>
        <FilaElegible texto={valor.direccion} activo rol="button" onPress={() => onCambiar(null)} detalle="Tocá para cambiar de cliente" />
      </View>
    )
  }
  return (
    <View style={{ gap: space[2] }}>
      <Field label="Cliente" value={busqueda} onChangeText={setBusqueda} placeholder="Buscá por dirección o razón social" limpiable error={error} />
      {q.isLoading ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Buscando clientes…</Text> : null}
      {q.isError ? <Notice tone="peligro">{mensajeDelServidor(q.error, 'No pudimos cargar los clientes.')}</Notice> : null}
      {!q.isLoading && !q.isError && items.length === 0 ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Ningún cliente coincide con la búsqueda.</Text> : null}
      {items.map((s) => (
        <FilaElegible key={s.id} texto={s.direccion || s.razonSocial} detalle={s.direccion ? s.razonSocial : undefined} activo={false} rol="button" onPress={() => onCambiar({ id: s.id, direccion: s.direccion || s.razonSocial })} />
      ))}
    </View>
  )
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
  const nombreDeposito = useDepositoPropioNombre()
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
      <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{nombreDeposito ? `Se registra en ${nombreDeposito}.` : 'Se registra en tu depósito.'}</Text>
      </Cuerpo>
    </BottomSheet>
  )
}
