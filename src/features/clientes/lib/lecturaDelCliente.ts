import { formatImporte } from '@/core/ui/fw/formatImporte'
import { textoCondicionPago } from '@/core/utils/cliente'
import { franjasDeFilas, textoHorario } from '@/core/utils/horario'
import { leerNumero } from '@/core/utils/numero'
import { formatearCuit } from '@/libs/reglas'
import type { DatosCliente } from '../hooks/useClienteForm'
import { filasHaciaDto } from './condicionesPago'

type Lectura = { etiqueta: string; texto: (d: DatosCliente) => string }

const textoCondiciones = (d: DatosCliente) => {
  const lista = filasHaciaDto(d.condiciones)
  return lista.map(c => (lista.length > 1 && c.predeterminada ? `${textoCondicionPago(c)} (predeterminada)` : textoCondicionPago(c))).join(' · ')
}

/** Cómo se nombra y se lee cada dato editable del cliente, para comparar lo cargado con lo guardado. */
export const LECTURA_DEL_CLIENTE: { [C in keyof DatosCliente]?: Lectura } = {
  direccion: { etiqueta: 'Dirección de entrega', texto: d => d.direccion },
  localidad: { etiqueta: 'Localidad', texto: d => d.localidad },
  nombreFantasia: { etiqueta: 'Nombre del local', texto: d => d.nombreFantasia },
  cuit: { etiqueta: 'CUIT', texto: d => formatearCuit(d.cuit) },
  razonSocial: { etiqueta: 'Razón social', texto: d => d.razonSocial },
  condicionIva: { etiqueta: 'Condición frente al IVA', texto: d => d.condicionIva },
  nombreContacto: { etiqueta: 'Persona de contacto', texto: d => d.nombreContacto },
  telefono: { etiqueta: 'Teléfono', texto: d => d.telefono },
  email: { etiqueta: 'Email', texto: d => d.email },
  condiciones: { etiqueta: 'Condiciones de pago', texto: textoCondiciones },
  tope: { etiqueta: 'Tope de crédito', texto: d => (d.tope.trim() === '' ? 'Sin tope' : formatImporte(leerNumero(d.tope))) },
  horario: { etiqueta: 'Horario de entrega', texto: d => textoHorario(franjasDeFilas(d.horario)) ?? 'Sin horario' },
}
