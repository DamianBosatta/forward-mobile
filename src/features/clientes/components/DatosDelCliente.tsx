import React from 'react'
import { View } from 'react-native'
import { Lock, Pencil } from 'lucide-react-native'
import { TotalsRow } from '@/core/ui/fw'
import { space } from '@/libs/theme'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { textoCondicionPago } from '@/core/utils/cliente'
import { textoHorario } from '@/core/utils/horario'
import { formatearCuit } from '@/libs/reglas/cuit'
import { formatearTelefono } from '@/libs/reglas/telefono'
import { puedePedirCambio, sensiblesBloqueados } from '@/features/socios/lib/camposSensibles'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'
import { Datos, Seccion } from '@/features/socios/components/PiezasDeFicha'
import { FilaBloqueada } from '@/features/socios/components/FilaBloqueada'
import { useDireccionesEntrega } from '@/libs/api-client/direcciones-entrega'
import type { EstadoCuentaDto } from '@/libs/api-client/types'
import type { SocioDetailDto } from '@/libs/api-client/types'
import { CreditoDelCliente } from './CreditoDelCliente'
import { LocalesDeEntrega } from './LocalesDeEntrega'

export const AVISO_CONDICION_PAGO = 'Solo la cambia quien puede autorizar ventas'

interface Props {
  cliente: SocioDetailDto
  /** Sin cuenta visible no llega, y el bloque de crédito no se muestra. */
  estado: EstadoCuentaDto | undefined
  /** El servidor dice que es de tu cartera y tenés Clientes:Update. */
  puedeEditar: boolean
  puedeSolicitar: boolean
  onEditar: (paso: PasoDeEdicion) => void
  onPedirCambio: () => void
}

/** Los datos del cliente en bloques, cada uno con su "Editar" (o "Pedir cambio" donde está bloqueado). */
export function DatosDelCliente({ cliente, estado, puedeEditar, puedeSolicitar, onEditar, onPedirCambio }: Props) {
  const puedeAutorizar = useAuthStore(s => s.hasCapability('CAP_AUTORIZAR_VENTA'))
  const esAdmin = useAuthStore(s => s.isAdmin())
  // La dirección, la razón social y el CUIT solo los cambia un administrador (regla de la web); el resto los pide.
  const bloqueado = sensiblesBloqueados(esAdmin, true, { razonSocial: cliente.razonSocial, cuit: cliente.cuit ?? '', direccion: cliente.direccion ?? '' })
  const pide = puedePedirCambio(esAdmin, puedeSolicitar)
  const accion = (paso: PasoDeEdicion, estaBloqueado = false) => {
    if (estaBloqueado && pide) return { label: 'Pedir cambio', icono: Lock, onPress: onPedirCambio }
    if (!estaBloqueado && puedeEditar) return { label: 'Editar', icono: Pencil, onPress: () => onEditar(paso) }
    return undefined
  }
  const condicion = textoCondicionPago(cliente.condicionPago)
  const vendedor = cliente.vendedorResponsableNombre?.trim()
  const hayCredito =
    !!estado &&
    (cliente.topeCredito != null || estado.saldoAFavor > 0 || typeof estado.creditoDisponible === 'number' || (estado.tieneDeudaVencida === true && typeof estado.deudaVencida === 'number'))

  // Con varios locales, la dirección de arriba no alcanza para saber adónde ir: el bloque va primero.
  const conVariosLocales = (useDireccionesEntrega(cliente.id).data?.length ?? 0) > 1
  const locales = <LocalesDeEntrega key="locales" clienteId={cliente.id} puedeAgregar={puedeSolicitar} />

  return (
    <View style={{ gap: space[3] }}>
      {conVariosLocales ? locales : null}
      <Seccion testID="bloque-contacto" titulo="Contacto" accion={accion('contacto')}>
        <Datos
          filas={[
            { etiqueta: 'Teléfono', valor: formatearTelefono(cliente.telefono) ?? cliente.telefono },
            { etiqueta: 'Persona de contacto', valor: cliente.nombreContacto },
            { etiqueta: 'Email', valor: cliente.email },
          ]}
        />
      </Seccion>
      <Seccion testID="bloque-direccion" titulo="Dirección de entrega" accion={accion('direccion', bloqueado.direccion)}>
        <Datos
          filas={[
            { etiqueta: 'Dirección', valor: cliente.direccion },
            { etiqueta: 'Localidad', valor: cliente.localidad },
            { etiqueta: 'Horario', valor: textoHorario(cliente.horario) },
          ]}
        />
      </Seccion>
      <Seccion testID="bloque-fiscales" titulo="Datos fiscales" accion={accion('fiscales', bloqueado.razonSocial || bloqueado.cuit)}>
        <Datos
          filas={[
            { etiqueta: 'Razón social', valor: cliente.razonSocial },
            { etiqueta: 'CUIT', valor: formatearCuit(cliente.cuit) },
            { etiqueta: 'Condición frente al IVA', valor: cliente.condicionIva },
          ]}
        />
      </Seccion>
      <Seccion testID="bloque-pago" titulo="Condición de pago" accion={puedeAutorizar ? accion('pago') : undefined}>
        {puedeAutorizar ? (
          <Datos filas={[{ etiqueta: 'Plazo', valor: condicion }]} />
        ) : (
          <FilaBloqueada etiqueta="Condición de pago" valor={condicion} razon={AVISO_CONDICION_PAGO} />
        )}
      </Seccion>
      {estado && hayCredito ? (
        <Seccion testID="bloque-credito" titulo="Crédito">
          {cliente.topeCredito != null ? <TotalsRow label="Tope de crédito" importe={cliente.topeCredito} /> : null}
          <CreditoDelCliente estado={estado} sinAviso />
          {estado.saldoAFavor > 0 ? <TotalsRow label="A favor" importe={estado.saldoAFavor} /> : null}
        </Seccion>
      ) : null}
      {vendedor ? (
        <Seccion testID="bloque-gestion" titulo="Gestión">
          <Datos filas={[{ etiqueta: 'Vendedor', valor: vendedor }]} />
        </Seccion>
      ) : null}
      {conVariosLocales ? null : locales}
    </View>
  )
}
