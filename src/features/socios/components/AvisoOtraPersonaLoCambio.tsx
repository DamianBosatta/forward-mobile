import React, { useRef, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { BottomSheet, Button } from '@/core/ui/fw'
import type { CampoEnConflicto, Elegidos } from '../lib/loNoTocado'
import { OpcionesRadio } from './OpcionesRadio'

const TITULO = 'Otra persona cambió esto'

interface Props<C extends string> {
  /** `null`: no hay nada que elegir y el aviso no se muestra. */
  campos: readonly CampoEnConflicto<C>[] | null
  onElegir: (elegidos: Elegidos<C>) => void
  /** Vuelve al formulario con lo escrito, sin guardar. */
  onCerrar: () => void
}

/** Antes de guardar: otra persona cambió el mismo dato. Muestra los dos valores y se elige cuál queda, sin ninguno puesto de antemano. */
export function AvisoOtraPersonaLoCambio<C extends string>({ campos, onElegir, onCerrar }: Props<C>) {
  return campos ? (
    <BottomSheet visible onClose={onCerrar} accessibilityLabel={TITULO}>
      <Contenido campos={campos} onElegir={onElegir} onCerrar={onCerrar} />
    </BottomSheet>
  ) : null
}

function Contenido<C extends string>({ campos, onElegir, onCerrar }: Omit<Props<C>, 'campos'> & { campos: readonly CampoEnConflicto<C>[] }) {
  const c = useColors()
  const [elegidos, setElegidos] = useState<Elegidos<C>>({})
  // Dos toques seguidos guardan una sola vez: el aviso tarda un render en irse.
  const enviado = useRef(false)
  const falta = campos.some(({ campo }) => !elegidos[campo])
  const guardar = () => {
    if (enviado.current) return
    enviado.current = true
    onElegir(elegidos)
  }

  return (
    <>
      <View style={{ gap: space[1] }}>
        <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>{TITULO}</Text>
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
          {`Fue mientras lo editabas. Todavía no se guardó nada: elegí qué dato queda${campos.length > 1 ? ' en cada caso' : ''}.`}
        </Text>
      </View>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space[4] }}>
        {campos.map(({ campo, etiqueta, mio, guardado }) => (
          <OpcionesRadio<'mio' | 'guardado' | ''>
            key={campo}
            enTarjeta
            titulo={etiqueta}
            opciones={[{ value: 'mio', label: `Lo que cargaste: ${mio}` }, { value: 'guardado', label: `Lo que quedó guardado: ${guardado}` }]}
            valor={elegidos[campo] ?? ''}
            onChange={v => { if (v) setElegidos(previos => ({ ...previos, [campo]: v })) }}
          />
        ))}
      </ScrollView>
      <View style={{ gap: space[2] }}>
        <Button label="Guardar" onPress={guardar} disabled={falta} />
        <Button label="Seguir editando" variant="secundario" onPress={onCerrar} />
      </View>
    </>
  )
}
