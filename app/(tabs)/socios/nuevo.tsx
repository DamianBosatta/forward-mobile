import React from 'react'
import { idDeRuta, useParametrosDeRuta } from '@/core/navigation/parametrosDeRuta'
import { ClienteForm } from '@/features/clientes/components/ClienteForm'
import { AltaDeSocio } from '@/features/socios/alta/components/AltaDeSocio'

/** Alta (por pasos) y edición de cliente. Lo tipeado se conserva al salir por el menú lateral y volver; cambiar de registro la rearma. */
export default function ClienteFormScreen() {
  const { id } = useParametrosDeRuta({ id: idDeRuta })
  return id ? <ClienteForm key={id} id={id} /> : <AltaDeSocio key="nuevo" tipoInicial="cliente" />
}
