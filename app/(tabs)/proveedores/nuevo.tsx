import React from 'react'
import { idDeRuta, useParametrosDeRuta } from '@/core/navigation/parametrosDeRuta'
import { ProveedorForm } from '@/features/proveedores/components/ProveedorForm'
import { AltaDeSocio } from '@/features/socios/alta/components/AltaDeSocio'

/** Alta (por pasos) y edición de proveedor. Lo tipeado se conserva al salir por el menú lateral y volver; cambiar de registro la rearma. */
export default function ProveedorFormScreen() {
  const { id } = useParametrosDeRuta({ id: idDeRuta })
  return id ? <ProveedorForm key={id} id={id} /> : <AltaDeSocio key="nuevo" tipoInicial="proveedor" />
}
