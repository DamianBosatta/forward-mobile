import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { Plus } from 'lucide-react-native'
import { maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, Notice } from '@/core/ui/fw'
import { Esqueletos } from '@/core/ui/estados'
import { useCrearDireccionEntrega, useDireccionesEntrega } from '@/libs/api-client/direcciones-entrega'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { lineaDeLocalidad, textoDeHorario } from '@/features/venta-nueva/lib/direccionEntrega'
import { datosDeDireccion, type FormDireccionNueva } from '../lib/direccion'
import { DireccionSheet } from './DireccionSheet'

const ESQUELETO = [{ alto: 24 }, { alto: 64 }]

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
    <View testID="locales-de-entrega" style={{ backgroundColor: c.surface, borderRadius: radii.tarjeta, padding: space[4], gap: space[3] }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.seccion, color: c.text }}>Locales de entrega</Text>
      {consulta.isLoading ? (
        <Esqueletos bloques={ESQUELETO} />
      ) : consulta.isError && consulta.data === undefined ? (
        <View style={{ gap: space[2] }}>
          <Notice tone="peligro" title="No pudimos cargar los locales.">Revisá la señal y probá de nuevo.</Notice>
          <Button label="Reintentar" variant="secundario" onPress={() => { void consulta.refetch() }} />
        </View>
      ) : lista.length === 0 ? (
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>Todavía no tiene locales cargados.</Text>
      ) : (
        lista.map((d) => {
          const horario = textoDeHorario(d)
          return (
            <View key={d.id} testID="local-de-entrega" style={{ gap: space[1], padding: space[3], borderRadius: radii.tile, backgroundColor: c.surface2 }}>
              <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{d.direccion}</Text>
              <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>
                {[lineaDeLocalidad(d), d.esPrincipal ? 'Principal' : '', d.sinUbicar ? 'Sin ubicar' : ''].filter(Boolean).join(' · ')}
              </Text>
              {horario ? <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{horario}</Text> : null}
            </View>
          )
        })
      )}
      {puedeAgregar ? <Button label="Agregar local" variant="secundario" icon={Plus} onPress={() => { setErrorAlAgregar(null); setHoja(true) }} /> : null}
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
    </View>
  )
}
