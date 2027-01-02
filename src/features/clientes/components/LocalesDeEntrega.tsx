import { mensajeDeConsulta } from '@/core/api/errores'
import React, { useState } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import { MapPin } from 'lucide-react-native'
import { maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, Notice } from '@/core/ui/fw'
import { Esqueletos } from '@/core/ui/estados'
import { useCrearDireccionEntrega, useDireccionesEntrega, type DireccionEntrega } from '@/libs/api-client/direcciones-entrega'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { lineaDeLocalidad, textoDeHorario } from '@/features/venta-nueva/lib/direccionEntrega'
import { BotonWhatsApp } from '@/features/socios/components/BotonWhatsApp'
import { Seccion } from '@/features/socios/components/PiezasDeFicha'
import { formatearTelefono } from '@/libs/reglas/telefono'
import { urlMapa, urlWhatsApp } from '../lib/contacto'
import { datosDeDireccion, type FormDireccionNueva } from '../lib/direccion'
import { DireccionSheet } from './DireccionSheet'
import { enPausaSinDatos } from '@/core/network/sinConexion'

const ESQUELETO = [{ alto: 24 }, { alto: 64 }]
/** Lo mínimo para leer la dirección al lado de los botones; con menos, los botones pasan abajo. */
const ANCHO_MINIMO_DEL_TEXTO = 180

interface Props {
  clienteId: string
  /** Solo quien puede agregar al cliente ve "Agregar local". Cambiar uno existente no va por acá: es del depósito. */
  puedeAgregar: boolean
}

/**
 * "Locales de entrega" de la ficha: las direcciones del cliente (un CUIT, varias direcciones) y alta de un local nuevo
 * en la misma hoja que usa la venta. Editar o borrar un local existente no se hace desde la app del vendedor.
 */
export function LocalesDeEntrega({ clienteId, puedeAgregar }: Props) {
  const c = useColors()
  const consulta = useDireccionesEntrega(clienteId)
  const crear = useCrearDireccionEntrega(clienteId)
  const [hoja, setHoja] = useState(false)
  const [errorAlAgregar, setErrorAlAgregar] = useState<string | null>(null)
  const lista = consulta.data ?? []
  const sinSenal = enPausaSinDatos(consulta)

  const guardar = async (f: FormDireccionNueva) => {
    setErrorAlAgregar(null)
    try {
      await crear.mutateAsync(datosDeDireccion(f))
      setHoja(false)
    } catch (e) {
      setErrorAlAgregar(mensajeDelServidor(e, 'No se pudo guardar el local.'))
    }
  }

  return (
    <Seccion
      testID="locales-de-entrega"
      titulo="Locales de entrega"
      accion={puedeAgregar ? { label: 'Agregar', icono: MapPin, onPress: () => { setErrorAlAgregar(null); setHoja(true) } } : undefined}
    >
      {consulta.isLoading ? (
        <Esqueletos bloques={ESQUELETO} />
      ) : (consulta.isError || sinSenal) && consulta.data === undefined ? (
        <View style={{ gap: space[2] }}>
          <Notice tone="peligro" title="No pudimos cargar los locales.">{sinSenal ? mensajeDeConsulta(consulta, '') : 'Revisá la señal y probá de nuevo.'}</Notice>
          <Button label="Reintentar" variant="secundario" onPress={() => { void consulta.refetch() }} />
        </View>
      ) : lista.length === 0 ? (
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>Todavía no tiene locales cargados.</Text>
      ) : (
        lista.map((d, i) => <Local key={d.id} d={d} primero={i === 0} />)
      )}
      <DireccionSheet
        visible={hoja}
        titulo="Local nuevo"
        textoGuardar="Guardar local"
        etiquetaNombre="Nombre del local"
        guardando={crear.isPending}
        error={errorAlAgregar}
        onClose={() => setHoja(false)}
        onGuardar={guardar}
      />
    </Seccion>
  )
}

/** Un local con sus botones, que bajan juntos si la columna es angosta (ficha de la tablet). La persona no viene en la dirección: se muestra el nombre del local. */
function Local({ d, primero }: { d: DireccionEntrega; primero: boolean }) {
  const c = useColors()
  const horario = textoDeHorario(d)
  const donde = [lineaDeLocalidad({ ...d, nombre: '' }), d.esPrincipal ? 'Principal' : '', d.sinUbicar ? 'Sin ubicar' : ''].filter(Boolean).join(' · ')
  const quien = [d.nombre, formatearTelefono(d.telefono) ?? d.telefono].filter(Boolean).join(' · ')
  const linea = (texto: string) => (
    <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{texto}</Text>
  )
  return (
    <View
      testID="local-de-entrega"
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2], paddingTop: primero ? 0 : space[3], borderTopWidth: primero ? 0 : 1, borderTopColor: c.border }}
    >
      <View style={{ flex: 1, minWidth: ANCHO_MINIMO_DEL_TEXTO, gap: space[1] }}>
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{d.direccion}</Text>
        {donde ? linea(donde) : null}
        {horario ? linea(horario) : null}
        {quien ? linea(quien) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: space[2] }}>
        {urlWhatsApp(d.telefono) ? <BotonWhatsApp telefono={d.telefono} nombre={d.nombre || d.direccion || 'el local'} onSinTelefono={() => {}} /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Cómo llegar a ${d.direccion}`}
          onPress={() => { void Linking.openURL(urlMapa(d.direccion ?? '')) }}
          android_ripple={{ color: c.border }}
          style={{ width: 44, height: 44, borderRadius: radii.pastilla, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceAlt }}
        >
          <MapPin size={20} color={c.brandInk} />
        </Pressable>
      </View>
    </View>
  )
}
