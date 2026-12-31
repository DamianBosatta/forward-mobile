import React from 'react'
import { Text, View } from 'react-native'
import { Lock, Pencil } from 'lucide-react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { StatusChip } from '@/core/ui/fw'
import { formatearCuit } from '@/libs/reglas/cuit'
import { formatearTelefono } from '@/libs/reglas/telefono'
import type { SocioDetailDto } from '@/libs/api-client/types'
import { puedePedirCambio, sensiblesBloqueados } from '@/features/socios/lib/camposSensibles'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'
import { Dato, Datos, Seccion } from '@/features/socios/components/PiezasDeFicha'
import { condicionBreve, horariosDeEntrega } from '../lib/proveedor'

interface Props {
  proveedor: SocioDetailDto
  puedeEditar: boolean
  esAdmin: boolean
  onEditar: (paso: PasoDeEdicion) => void
  onPedirCambio: () => void
}

/** Datos de la ficha del proveedor en bloques, cada uno con su "Editar" (o "Pedir cambio" si el campo está bloqueado). */
export function DatosDelProveedor({ proveedor, puedeEditar, esAdmin, onEditar, onPedirCambio }: Props) {
  const c = useColors()
  const bloqueo = sensiblesBloqueados(esAdmin, true, proveedor)
  const pide = puedePedirCambio(esAdmin, puedeEditar)
  const accion = (paso: PasoDeEdicion, bloqueado = false) => {
    if (!puedeEditar) return undefined
    return bloqueado && pide
      ? { label: 'Pedir cambio', icono: Lock, onPress: onPedirCambio }
      : { label: 'Editar', icono: Pencil, onPress: () => onEditar(paso) }
  }
  const horarios = horariosDeEntrega(proveedor)

  return (
    <View style={{ gap: space[3] }}>
      <Seccion titulo="Contacto" accion={accion('contacto')}>
        <Datos
          filas={[
            { etiqueta: 'Teléfono', valor: formatearTelefono(proveedor.telefono) ?? proveedor.telefono },
            { etiqueta: 'Persona de contacto', valor: proveedor.nombreContacto },
            { etiqueta: 'Email', valor: proveedor.email },
          ]}
        />
      </Seccion>
      <Seccion titulo="Dirección" accion={accion('direccion', bloqueo.direccion)}>
        <Datos
          filas={[
            { etiqueta: 'Dirección', valor: proveedor.direccion },
            { etiqueta: 'Localidad', valor: proveedor.localidad },
          ]}
        />
      </Seccion>
      <Seccion titulo="Datos fiscales" accion={accion('fiscales', bloqueo.razonSocial || bloqueo.cuit)}>
        <Datos
          filas={[
            { etiqueta: 'Razón social', valor: proveedor.razonSocial },
            { etiqueta: 'CUIT', valor: formatearCuit(proveedor.cuit) },
            { etiqueta: 'Condición frente al IVA', valor: proveedor.condicionIva },
          ]}
        />
      </Seccion>
      <Seccion titulo="Condición de pago" accion={accion('pago')}>
        <Datos filas={[{ etiqueta: 'Plazo', valor: condicionBreve(proveedor.condicionPago) ?? 'Sin cargar' }]} />
        <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: space[3], gap: space[2] }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}>
            <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Horarios de entrega</Text>
            {/* El chip desaparece cuando el dato es real (D10). */}
            {horarios.confirmados ? null : <StatusChip estado="pendiente" label="A confirmar" />}
          </View>
          {horarios.tramos.map(t => <Dato key={t.dias} etiqueta={t.dias} valor={t.horario} />)}
          {horarios.tramos.length === 0 ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Todavía no hay horarios cargados.</Text> : null}
        </View>
      </Seccion>
    </View>
  )
}
