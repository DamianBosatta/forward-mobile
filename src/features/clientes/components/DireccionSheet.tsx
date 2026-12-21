import React, { useEffect, useState } from 'react'
import { ScrollView, Text } from 'react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { BottomSheet, Button, Field, Notice } from '@/core/ui/fw'
import { erroresDeDireccion, FORM_DIRECCION_VACIO, type FormDireccionNueva } from '../lib/direccion'
import { HorarioEntregaEditor } from './HorarioEntregaEditor'

interface Props {
  visible: boolean
  guardando: boolean
  /** Lo que dijo el servidor si no pudo guardar. */
  error: string | null
  onClose: () => void
  onGuardar: (f: FormDireccionNueva) => void
  /** Título de la hoja ("Dirección nueva" en la venta, "Local nuevo" en la ficha). */
  titulo?: string
  /** Texto del botón de guardar. */
  textoGuardar?: string
  /** Etiqueta del campo de nombre ("Nombre del local" en la ficha). */
  etiquetaNombre?: string
}

/**
 * Hoja de alta de dirección, compartida por la venta (maqueta mobile-venta-direccion, estado hoja) y la ficha del cliente: nombre, calle y número, localidad,
 * horario de recepción y teléfono. Nombre, calle y localidad son obligatorios; la ubicación en el mapa se carga después
 * (la dirección queda "Sin ubicar" y se puede usar igual, S11).
 */
export function DireccionSheet({ visible, guardando, error, onClose, onGuardar, titulo = 'Dirección nueva', textoGuardar = 'Guardar', etiquetaNombre = 'Nombre de la dirección' }: Props) {
  const c = useColors()
  const [f, setF] = useState<FormDireccionNueva>(FORM_DIRECCION_VACIO)
  const [intento, setIntento] = useState(false)
  // Cada vez que se abre arranca en blanco.
  useEffect(() => { if (visible) { setF(FORM_DIRECCION_VACIO); setIntento(false) } }, [visible])
  const errores = erroresDeDireccion(f)
  const cambiar = <K extends keyof FormDireccionNueva>(k: K, v: FormDireccionNueva[K]) => setF((x) => ({ ...x, [k]: v }))
  const guardar = () => {
    setIntento(true)
    if (Object.keys(errores).length === 0) onGuardar(f)
  }
  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel={titulo}>
      <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>{titulo}</Text>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space[3] }} style={{ flexShrink: 1 }}>
        <Field label={etiquetaNombre} labelSuffix="*" value={f.nombre} onChangeText={(v) => cambiar('nombre', v)} placeholder="Ej: Local centro"
          maxLength={120} error={intento ? errores.nombre : undefined} />
        <Field label="Calle y número" labelSuffix="*" value={f.direccion} onChangeText={(v) => cambiar('direccion', v)} placeholder="Ej: Güemes 3480"
          maxLength={250} error={intento ? errores.direccion : undefined} />
        <Field label="Localidad" labelSuffix="*" help="Para armar el recorrido" value={f.localidad} onChangeText={(v) => cambiar('localidad', v)}
          placeholder="Ej: Mar del Plata" maxLength={100} error={intento ? errores.localidad : undefined} />
        <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>Horario de recepción</Text>
        <HorarioEntregaEditor filas={f.horario} onChange={(v) => cambiar('horario', v)} mostrarErrores={intento} />
        {intento && errores.horario ? <Text accessibilityRole="alert" style={{ ...typeScale.secundario, color: c.chip.anulado.text }}>{errores.horario}</Text> : null}
        <Field label="Teléfono (opcional)" value={f.telefono} onChangeText={(v) => cambiar('telefono', v)} placeholder="Ej: 223 455-1020"
          keyboardType="phone-pad" maxLength={50} />
        {error ? <Notice tone="peligro">{error}</Notice> : null}
      </ScrollView>
      <Button label={guardando ? 'Guardando…' : textoGuardar} loading={guardando} disabled={guardando} onPress={guardar} />
      <Button label="Cancelar" variant="secundario" onPress={onClose} />
    </BottomSheet>
  )
}
