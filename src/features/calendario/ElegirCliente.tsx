import React, { useEffect, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { marcaDeContorno, radii, space, typeScale, useColors } from '@/libs/theme'
import { Field, Notice, pesoSemibold } from '@/core/ui/fw'
import { useSocios } from '@/libs/api-client/socios'
import { mensajeDeConsulta } from '@/core/api/errores'
import { useSubirEnElCuerpo } from './Cuerpo'
import type { FormularioTarea } from './tarea'
import { enPausaSinDatos } from '@/core/network/sinConexion'

/** Fila elegible con tilde (cliente, persona, repetición): 56 pt, el elegido con contorno y con tilde, nunca solo color. */
export function FilaElegible({ texto, detalle, activo, onPress, rol }: { texto: string; detalle?: string; activo: boolean; onPress: () => void; rol: 'radio' | 'button' }) {
  const c = useColors()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={rol}
      accessibilityLabel={detalle ? `${texto}, ${detalle}` : texto}
      accessibilityState={{ checked: activo }}
      android_ripple={{ color: c.surface2 }}
      style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], paddingVertical: space[2], borderRadius: radii.contorno, ...marcaDeContorno(c, activo) }}
    >
      {activo ? <Check size={18} color={c.text} strokeWidth={2.5} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{texto}</Text>
        {detalle ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{detalle}</Text> : null}
      </View>
    </Pressable>
  )
}

/**
 * Cliente de un evento o una tarea: se muestra por su dirección (el punto de entrega) y la razón social va debajo.
 * Con `opcional` no lista nada hasta que se busca, y el elegido se puede quitar sin elegir otro.
 */
export function ElegirCliente({ valor, error, opcional = false, onCambiar }: { valor: FormularioTarea['cliente']; error?: string; opcional?: boolean; onCambiar: (c: FormularioTarea['cliente']) => void }) {
  const c = useColors()
  const [busqueda, setBusqueda] = useState('')
  const buscando = busqueda.trim().length > 0
  const pide = !opcional || buscando
  const q = useSocios({ tipo: 1, activo: true, pageSize: 20, search: buscando ? busqueda.trim() : undefined }, { enabled: valor === null && pide })
  const etiqueta = opcional ? 'Cliente (opcional)' : 'Cliente'
  const items = pide ? (q.data?.items ?? []) : []
  const sinSenal = enPausaSinDatos({ data: q.isPlaceholderData && items.length === 0 ? undefined : q.data, fetchStatus: q.fetchStatus })
  const subir = useSubirEnElCuerpo()
  const y = useRef(0)
  const hayResultados = buscando && items.length > 0
  // Con el teclado abierto los resultados quedaban debajo de lo visible: al buscar, el campo sube y se ven.
  useEffect(() => {
    if (buscando) subir(y.current)
  }, [buscando, hayResultados, subir])

  if (valor) {
    return (
      <View style={{ gap: space[2] }}>
        <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>{etiqueta}</Text>
        <FilaElegible texto={valor.direccion} activo rol="button" onPress={() => onCambiar(null)} detalle={opcional ? 'Tocá para quitarlo o elegir otro' : 'Tocá para cambiar de cliente'} />
      </View>
    )
  }
  return (
    <View testID="elegir-cliente" onLayout={(e) => { y.current = e.nativeEvent.layout.y }} style={{ gap: space[2] }}>
      <Field label={etiqueta} value={busqueda} onChangeText={setBusqueda} placeholder="Buscá por dirección o razón social" limpiable error={error} />
      {q.isLoading ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Buscando clientes…</Text> : null}
      {q.isError || sinSenal ? <Notice tone="peligro">{mensajeDeConsulta(q, 'No pudimos cargar los clientes.')}</Notice> : null}
      {pide && !q.isLoading && !q.isError && !sinSenal && items.length === 0 ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Ningún cliente coincide con la búsqueda.</Text> : null}
      {items.map((s) => (
        <FilaElegible key={s.id} texto={s.direccion || s.razonSocial} detalle={s.direccion ? s.razonSocial : undefined} activo={false} rol="button" onPress={() => {
          // Opcional: al quitarlo, el campo vuelve vacío.
          if (opcional) setBusqueda('')
          onCambiar({ id: s.id, direccion: s.direccion || s.razonSocial })
        }} />
      ))}
    </View>
  )
}
