import { Linking } from 'react-native'
import { Banknote, FileText, Pencil, Phone, MapPin, ShoppingCart } from 'lucide-react-native'
import { formatearTelefono } from '@/libs/reglas/telefono'
import { urlLlamar, urlMapa } from '@/features/clientes/lib/contacto'
import type { OpcionDeSocio } from '../components/MenuDeSocio'

export interface DatosDelMenu {
  lado: 'cliente' | 'proveedor'
  telefono?: string | null
  direccion?: string | null
  /** "Me debe $ X"; null si esta persona no ve el saldo. */
  saldo: string | null
  /** Cada acción viene solo si la persona puede hacerla; el permiso lo resuelve quien llama. */
  onVerCuenta: (() => void) | null
  onEditar: (() => void) | null
  /** Nueva venta o nueva compra. */
  onOperar: (() => void) | null
  /** Cobrar o pagar. */
  onCobrar: (() => void) | null
}

/** Opciones de los tres puntos de la cartera de clientes y de proveedores. */
export function opcionesDeMenu({ lado, telefono, direccion, saldo, onVerCuenta, onEditar, onOperar, onCobrar }: DatosDelMenu): OpcionDeSocio[] {
  const cliente = lado === 'cliente'
  const tel = telefono?.trim()
  const dir = direccion?.trim()
  const opciones: (OpcionDeSocio | null)[] = [
    tel ? { clave: 'llamar', icono: Phone, label: 'Llamar', detalle: formatearTelefono(tel) ?? tel, onPress: () => void Linking.openURL(urlLlamar(tel)) } : null,
    dir ? { clave: 'llegar', icono: MapPin, label: 'Cómo llegar', onPress: () => void Linking.openURL(urlMapa(dir)) } : null,
    onVerCuenta ? { clave: 'cuenta', icono: FileText, label: 'Ver la cuenta', detalle: saldo ?? undefined, onPress: onVerCuenta } : null,
    onEditar ? { clave: 'editar', icono: Pencil, label: 'Editar', onPress: onEditar } : null,
    onOperar ? { clave: 'operar', icono: ShoppingCart, label: cliente ? 'Nueva venta' : 'Nueva compra', onPress: onOperar } : null,
    onCobrar ? { clave: 'cobrar', icono: Banknote, label: cliente ? 'Cobrar' : 'Pagar', onPress: onCobrar } : null,
  ]
  return opciones.filter((o): o is OpcionDeSocio => o !== null)
}
