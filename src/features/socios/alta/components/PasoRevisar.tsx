import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { formatearCuit } from '@/libs/reglas'
import { formatearTelefono } from '@/libs/reglas/telefono'
import { Notice } from '@/core/ui/fw'
import { expandirFilas, horaValida, textoHorario } from '@/core/utils/horario'
import { AVISO_ALTA } from '@/features/clientes/components/ClienteForm'
import { TIPOS_PAGO } from '@/features/clientes/lib/cliente'
import { condicionBreve } from '@/features/proveedores/lib/proveedor'
import { condicionPagoParaEnviar } from '@/features/clientes/lib/cliente'
import { textoDeIva, type PasoDelAlta } from '../lib/alta'
import type { useAltaDeSocio } from '../hooks/useAltaDeSocio'

type Alta = ReturnType<typeof useAltaDeSocio>

function Tarjeta({ titulo, paso, alta, children }: { titulo: string; paso: PasoDelAlta; alta: Alta; children: React.ReactNode }) {
  const c = useColors()
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radii.tarjetaGrande, padding: space[5], gap: space[3] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.seccion, color: c.text }}>{titulo}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${titulo}`} onPress={() => alta.irAlPaso(paso)} android_ripple={{ color: c.surfaceAlt }} style={{ minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' }}>
          <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.cuerpoDestacado, color: c.accentText }}>Editar</Text>
        </Pressable>
      </View>
      {children}
    </View>
  )
}

function Fila({ etiqueta, valor }: { etiqueta: string; valor?: string | null }) {
  const c = useColors()
  if (!valor?.trim()) return null
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[4] }}>
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{etiqueta}</Text>
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.text, flexShrink: 1, textAlign: 'right' }}>{valor}</Text>
    </View>
  )
}

const horarioEnTexto = (filas: Alta['datos']['horario']) =>
  textoHorario(expandirFilas(filas.filter(f => horaValida(f.desde) && horaValida(f.hasta)).map(f => ({ ...f, desde: horaValida(f.desde)!, hasta: horaValida(f.hasta)! }))))

/** Last step: what will be saved, with an "Editar" per card that goes back to its step. */
export function PasoRevisar({ alta }: { alta: Alta }) {
  const { datos, esCliente, proveedor } = alta
  const cuit = datos.cuit.trim() ? formatearCuit(datos.cuit) : ''
  const quien = (
    <Tarjeta titulo="Quién es" paso="quien" alta={alta}>
      <Fila etiqueta="CUIT" valor={cuit} />
      <Fila etiqueta="Razón social" valor={datos.razonSocial} />
      <Fila etiqueta="IVA" valor={datos.condicionIva ? textoDeIva(datos.condicionIva) : 'Lo defino al facturar'} />
      {!esCliente ? <Fila etiqueta="Condición de pago" valor={condicionBreve(condicionPagoParaEnviar(proveedor.datos.tipoPago, proveedor.datos.plazo)) ?? TIPOS_PAGO.find(t => t.value === proveedor.datos.tipoPago)?.label} /> : null}
    </Tarjeta>
  )
  if (!esCliente) {
    return (
      <View style={{ gap: space[4] }}>
        {quien}
        <Tarjeta titulo="Contacto y dirección" paso="contacto" alta={alta}>
          <Fila etiqueta="Dirección" valor={[datos.direccion.trim(), datos.localidad.trim()].filter(Boolean).join(', ')} />
          <Fila etiqueta="Contacto" valor={datos.nombreContacto} />
          <Fila etiqueta="Teléfono" valor={formatearTelefono(datos.telefono) ?? datos.telefono} />
          <Fila etiqueta="Email" valor={datos.email} />
          <Fila etiqueta="Entrega" valor={horarioEnTexto(proveedor.datos.franja)} />
        </Tarjeta>
      </View>
    )
  }
  return (
    <View style={{ gap: space[4] }}>
      {quien}
      <Tarjeta titulo="Dónde entregamos" paso="entrega" alta={alta}>
        <Fila etiqueta="Dirección" valor={[datos.direccion.trim(), datos.localidad.trim()].filter(Boolean).join(', ')} />
        <Fila etiqueta="Local" valor={datos.nombreFantasia} />
        <Fila etiqueta="Horario" valor={horarioEnTexto(datos.horario)} />
      </Tarjeta>
      <Tarjeta titulo="Contacto" paso="contacto" alta={alta}>
        <Fila etiqueta="Nombre" valor={datos.nombreContacto} />
        <Fila etiqueta="Teléfono" valor={formatearTelefono(datos.telefono) ?? datos.telefono} />
        <Fila etiqueta="Email" valor={datos.email} />
      </Tarjeta>
      <Notice tone="info">{AVISO_ALTA}</Notice>
    </View>
  )
}
