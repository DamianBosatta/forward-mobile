import React from 'react'
import { View } from 'react-native'
import { FileText, MapPin, Phone, SquarePen, Wallet, type LucideIcon } from 'lucide-react-native'
import { space } from '@/libs/theme'
import { FilaDeAccion } from '@/core/ui/fw'
import type { PasoDeEdicion } from '../lib/edicion'

export type BloqueDeEdicion = Exclude<PasoDeEdicion, 'elegir'>

export const BLOQUES_DE_EDICION: Record<BloqueDeEdicion, { nombre: string; titulo: string; icono: LucideIcon }> = {
  contacto: { nombre: 'Contacto', titulo: 'Editar contacto', icono: Phone },
  direccion: { nombre: 'Dirección', titulo: 'Editar dirección', icono: MapPin },
  fiscales: { nombre: 'Datos fiscales', titulo: 'Editar datos fiscales', icono: FileText },
  pago: { nombre: 'Condición de pago', titulo: 'Editar condición de pago', icono: Wallet },
}

export const TODOS_LOS_DATOS = 'Todos los datos'
export const SIN_PERMISO_PARA_EDITAR = 'No tenés permiso para editar estos datos.'

/** El aviso de un dato mal cargado que no está en la hoja abierta: qué es y dónde se corrige. */
export const faltaCorregir = (dato: string, bloque: BloqueDeEdicion | null) =>
  `Falta corregir ${dato} en «${bloque ? BLOQUES_DE_EDICION[bloque].nombre : TODOS_LOS_DATOS}».`

/** El primer paso de la hoja: los bloques que esta persona puede tocar y, al final, el formulario completo. */
export function ElegirQueCambiar({ bloques, onElegir, onTodos }: {
  bloques: readonly BloqueDeEdicion[]
  onElegir: (bloque: BloqueDeEdicion) => void
  onTodos: () => void
}) {
  return (
    <View style={{ gap: space[1] }}>
      {bloques.map(b => (
        <FilaDeAccion key={b} agrupada title={BLOQUES_DE_EDICION[b].nombre} icon={BLOQUES_DE_EDICION[b].icono} onPress={() => onElegir(b)} />
      ))}
      <FilaDeAccion agrupada title={TODOS_LOS_DATOS} icon={SquarePen} onPress={onTodos} />
    </View>
  )
}
