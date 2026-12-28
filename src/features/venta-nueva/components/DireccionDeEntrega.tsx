import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { Clock, Plus } from 'lucide-react-native'
import { GROSOR_CONTORNO, marcaDeContorno, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, MarcaRadio, Notice } from '@/core/ui/fw'
import { PressableFx } from '@/core/ui/fw/PressableFx'
import { Esqueletos } from '@/core/ui/estados'
import type { DireccionEntrega } from '@/libs/api-client/direcciones-entrega'
import type { DireccionEntregaVenta } from '../hooks/useDireccionEntregaVenta'
import { AVISO_GUARDADA_INACTIVA, AVISO_SIN_UBICAR, lineaDeLocalidad, textoDeHorario } from '../lib/direccionEntrega'
import { DireccionSheet } from '@/features/clientes/components/DireccionSheet'

const ESQUELETO = [{ alto: 24 }, { alto: 84 }, { alto: 84 }]

/** "Principal" y "Sin ubicar": el estado va escrito, nunca solo en el color. */
function Etiqueta({ texto, aviso }: { texto: string; aviso?: boolean }) {
  const c = useColors()
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: space[2], paddingVertical: 2, borderRadius: radii.pastilla, backgroundColor: aviso ? c.warning : c.brandSoft }}>
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.etiqueta, color: aviso ? c.onState : c.brandInk }}>{texto}</Text>
    </View>
  )
}

function Datos({ d }: { d: DireccionEntrega }) {
  const c = useColors()
  const horario = textoDeHorario(d)
  return (
    <View style={{ flex: 1, gap: space[1] }}>
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{d.direccion}</Text>
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{lineaDeLocalidad(d)}</Text>
      {d.esPrincipal || d.sinUbicar ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[1] }}>
          {d.esPrincipal ? <Etiqueta texto="Principal" /> : null}
          {d.sinUbicar ? <Etiqueta texto="Sin ubicar" aviso /> : null}
        </View>
      ) : null}
      {horario ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <Clock size={14} color={c.textSecondary} />
          <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{horario}</Text>
        </View>
      ) : null}
    </View>
  )
}

interface Props { dir: DireccionEntregaVenta }

/**
 * "¿Adónde va?" (maqueta mobile-venta-direccion): las direcciones de entrega del cliente con la principal elegida de
 * entrada, y "Agregar dirección nueva" en una hoja. Con una sola dirección se muestra compacta. Editar o borrar
 * direcciones existentes no está acá (S5): eso es un cambio sensible de la ficha del cliente.
 */
export function DireccionDeEntrega({ dir }: Props) {
  const c = useColors()
  const [hoja, setHoja] = useState(false)
  const abrirHoja = () => { dir.limpiarErrorAlAgregar(); setHoja(true) }
  const titulo = <Text accessibilityRole="header" style={{ ...typeScale.cuerpoDestacado, color: c.text }}>¿Adónde va?</Text>

  return (
    <View testID="direccion-de-entrega" style={{ gap: space[3], padding: space[5], borderRadius: radii.tarjetaPlana, backgroundColor: c.surface }}>
      {titulo}
      {dir.cargando ? (
        <View testID="direcciones-cargando"><Esqueletos bloques={ESQUELETO} /></View>
      ) : dir.error ? (
        <View style={{ gap: space[2] }}>
          <Notice tone="peligro" title="No pudimos cargar las direcciones.">Revisá la señal y probá de nuevo.</Notice>
          <Button label="Reintentar" variant="secundario" onPress={dir.reintentar} />
        </View>
      ) : (
        <>
          {dir.guardadaInactiva ? <Notice tone="advertencia" testID="aviso-direccion-inactiva">{AVISO_GUARDADA_INACTIVA}</Notice> : null}
          {dir.lista.length === 1 && dir.elegida ? (
            <View testID="direccion-unica" style={{ gap: space[2] }}>
              <Datos d={dir.elegida} />
            </View>
          ) : (
            <View accessibilityRole="radiogroup" accessibilityLabel="Dirección de entrega" style={{ gap: space[2] }}>
              {dir.lista.map((d) => {
                const elegida = d.id === dir.id
                return (
                  <PressableFx
                    key={d.id}
                    onPress={() => d.id && dir.elegir(d.id)}
                    accessibilityRole="radio"
                    accessibilityLabel={[d.direccion, lineaDeLocalidad(d), d.esPrincipal ? 'Principal' : '', d.sinUbicar ? 'Sin ubicar' : ''].filter(Boolean).join(', ')}
                    accessibilityState={{ checked: elegida }}
                    android_ripple={{ color: c.surfaceAlt }}
                    style={{ minHeight: 56, flexDirection: 'row', alignItems: 'flex-start', gap: space[3], padding: space[3] - GROSOR_CONTORNO, borderRadius: radii.contorno, ...marcaDeContorno(c, elegida, c.surface2) }}
                  >
                    <View style={{ paddingTop: 2 }}><MarcaRadio elegido={elegida} /></View>
                    <Datos d={d} />
                  </PressableFx>
                )
              })}
            </View>
          )}
          {dir.elegida?.sinUbicar ? <Notice tone="advertencia" testID="aviso-sin-ubicar">{AVISO_SIN_UBICAR}</Notice> : null}
          <Button
            label={dir.lista.length <= 1 ? 'Agregar otra dirección' : 'Agregar dirección nueva'}
            variant="secundario"
            icon={Plus}
            onPress={abrirHoja}
          />
        </>
      )}
      <DireccionSheet
        titulo="Dirección nueva"
        textoGuardar="Guardar y usar en esta venta"
        visible={hoja}
        guardando={dir.agregando}
        error={dir.errorAlAgregar}
        onClose={() => setHoja(false)}
        onGuardar={async (f) => { if (await dir.agregar(f)) setHoja(false) }}
      />
    </View>
  )
}
