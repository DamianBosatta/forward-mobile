import { condicionPagoParaEnviar, textoCondicionPago, type TipoCondicionPago } from '@/core/utils/cliente'
import { formatearCuit } from '@/libs/reglas'
import type { DatosProveedor } from '../hooks/useProveedorForm'

/** El formulario con tipo y plazo como UN dato: la condición de pago se toca, se compara y se guarda entera. */
export type DatosConPago = Omit<DatosProveedor, 'tipoPago' | 'plazo'> & { pago: { tipoPago: TipoCondicionPago; plazo: string } }

export const conPago = ({ tipoPago, plazo, ...resto }: DatosProveedor): DatosConPago => ({ ...resto, pago: { tipoPago, plazo: tipoPago === 'Contado' ? '' : plazo } })
export const aEditar = ({ pago, ...resto }: DatosConPago): DatosProveedor => ({ ...resto, ...pago })

/** Cómo se nombra y se lee cada dato editable del proveedor, para comparar lo cargado con lo guardado. */
export const LECTURA_DEL_PROVEEDOR: { [C in keyof DatosConPago]?: { etiqueta: string; texto: (d: DatosConPago) => string } } = {
  razonSocial: { etiqueta: 'Razón social', texto: d => d.razonSocial },
  cuit: { etiqueta: 'CUIT', texto: d => formatearCuit(d.cuit) },
  condicionIva: { etiqueta: 'Condición frente al IVA', texto: d => d.condicionIva },
  telefono: { etiqueta: 'Teléfono', texto: d => d.telefono },
  nombreContacto: { etiqueta: 'Persona de contacto', texto: d => d.nombreContacto },
  email: { etiqueta: 'Email', texto: d => d.email },
  direccion: { etiqueta: 'Dirección', texto: d => d.direccion },
  localidad: { etiqueta: 'Localidad', texto: d => d.localidad },
  pago: { etiqueta: 'Condición de pago', texto: d => textoCondicionPago(condicionPagoParaEnviar(d.pago.tipoPago, d.pago.plazo)) },
}
