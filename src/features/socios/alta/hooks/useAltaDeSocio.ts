import { useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import { useClienteForm, type DatosCliente, type DestinoAlGuardar, type PuntoConError } from '@/features/clientes/hooks/useClienteForm'
import { useProveedorForm, type DatosProveedor, type PuntoConErrorProveedor } from '@/features/proveedores/hooks/useProveedorForm'
import { validarFilas } from '@/core/utils/horario'
import { pasosDe, type PasoDelAlta, type TipoSocio } from '../lib/alta'
import { useSocioConMismoCuit } from './useSocioConMismoCuit'

/** Fields the client and the supplier forms share: typed once, written to both engines so switching the type keeps them. */
type CampoComun = 'cuit' | 'razonSocial' | 'condicionIva' | 'telefono' | 'direccion' | 'localidad' | 'nombreContacto' | 'email'

export interface SocioGuardado { id: string; tipo: TipoSocio; nombre: string; faltanCondicionesDeCompra?: string[] }

const CAMPOS_DE_CLIENTE_POR_PASO: Record<PasoDelAlta, readonly string[]> = {
  quien: ['cuit', 'razonSocial'],
  entrega: ['direccion', 'localidad', 'nombreFantasia', 'horario'],
  contacto: ['nombreContacto', 'telefono', 'email', 'condiciones', 'tope', 'saldoInicial'],
  revisar: [],
}
const CAMPOS_DE_PROVEEDOR_POR_PASO: Record<PasoDelAlta, readonly string[]> = {
  quien: ['cuit', 'razonSocial', 'pago'],
  entrega: [],
  contacto: ['email', 'franja'],
  revisar: [],
}

/**
 * State of the step-by-step alta of a client or a supplier. It does not own any rule: the save, the validations and the server
 * errors are those of `useClienteForm` / `useProveedorForm`; this hook decides which step is shown and what each step asks for.
 */
export function useAltaDeSocio(tipoInicial: TipoSocio) {
  const router = useRouter()
  const puedeCliente = useAuthStore(s => s.canDo('MOD_CLIENTES', 'create'))
  const puedeProveedor = useAuthStore(s => s.canDo('MOD_PROVEEDORES', 'create'))
  const [tipo, setTipo] = useState<TipoSocio>(tipoInicial)
  const [indice, setIndice] = useState(0)
  const [tocados, setTocados] = useState<Partial<Record<PasoDelAlta, boolean>>>({})
  const [guardado, setGuardado] = useState<SocioGuardado | null>(null)
  const [cuitEnUso, setCuitEnUso] = useState(false)
  const soltarRef = useRef<() => void>(() => undefined)

  const alGuardarCliente = (id: string, destino: DestinoAlGuardar) => {
    if (destino === 'vender') {
      soltarRef.current()
      router.replace({ pathname: '/(tabs)/ventas/nueva', params: { clienteId: id } })
    } else setGuardado({ id, tipo: 'cliente', nombre: nombreDelGuardado.current })
  }
  const nombreDelGuardado = useRef('')
  const cliente = useClienteForm(undefined, alGuardarCliente, { exigirLocalidad: true })
  const proveedor = useProveedorForm(undefined, (id, faltantes) => setGuardado({ id, tipo: 'proveedor', nombre: nombreDelGuardado.current, faltanCondicionesDeCompra: faltantes }))

  const esCliente = tipo === 'cliente'
  const provisorio = esCliente && cliente.datos.altaProvisoria
  const pasos = provisorio ? (['quien'] as const) : pasosDe(tipo)
  const paso = pasos[Math.min(indice, pasos.length - 1)]
  const datos = cliente.datos
  const cambiarComun = <K extends CampoComun>(campo: K, valor: string) => {
    setCuitEnUso(false)
    cliente.cambiar(campo as keyof DatosCliente, valor as never)
    proveedor.cambiar(campo as keyof DatosProveedor, valor as never)
  }

  const duplicado = useSocioConMismoCuit(datos.cuit, tipo)
  const bloqueadoPorCuit = duplicado?.mismoLado === true

  const errores = (p: PasoDelAlta): Record<string, string | undefined> => {
    if (esCliente) {
      const todos: Record<string, string | undefined> = { ...cliente.erroresAhora() }
      if (validarFilas(datos.horario).some(e => e)) todos.horario = 'Revisá el horario de entrega: hay filas con errores.'
      return Object.fromEntries(CAMPOS_DE_CLIENTE_POR_PASO[p].map(k => [k, todos[k]]).filter(([, v]) => v))
    }
    const todos: Record<string, string | undefined> = { ...proveedor.erroresAhora() }
    return Object.fromEntries(CAMPOS_DE_PROVEEDOR_POR_PASO[p].map(k => [k, todos[k]]).filter(([, v]) => v))
  }
  /** Errors of the step, shown only once the user tried to go on from it (or was sent back to it by a failed save). */
  const erroresVisibles = (p: PasoDelAlta) => (tocados[p] ? errores(p) : {})

  const irAlPaso = (p: PasoDelAlta) => { const i = pasos.indexOf(p); if (i >= 0) setIndice(i) }
  const marcar = (p: PasoDelAlta) => setTocados(t => ({ ...t, [p]: true }))

  const siguiente = () => {
    marcar(paso)
    if (Object.keys(errores(paso)).length > 0 || (paso === 'quien' && bloqueadoPorCuit)) return
    setIndice(Math.min(indice + 1, pasos.length - 1))
  }
  const atras = () => setIndice(Math.max(indice - 1, 0))

  const pasoDelPunto = (punto: PuntoConError | PuntoConErrorProveedor): PasoDelAlta => {
    const mapa = esCliente ? CAMPOS_DE_CLIENTE_POR_PASO : CAMPOS_DE_PROVEEDOR_POR_PASO
    return (['quien', 'entrega', 'contacto'] as const).find(p => mapa[p].includes(punto)) ?? 'revisar'
  }

  const guardar = async (destino: DestinoAlGuardar = 'ficha') => {
    nombreDelGuardado.current = (esCliente ? datos.nombreFantasia.trim() : '') || datos.razonSocial.trim()
    const punto = esCliente ? await cliente.guardar(destino) : await proveedor.guardar()
    if (!punto) return
    const p = pasoDelPunto(punto)
    // The CUIT passes the local rules but the server refused it: someone loaded it in the meantime.
    if (punto === 'cuit' && !errores('quien').cuit) setCuitEnUso(true)
    marcar(p)
    irAlPaso(p)
  }

  const { soltar } = useCambiosSinGuardar({ c: cliente.datos, p: proveedor.datos }, { activo: !guardado })
  soltarRef.current = soltar

  return {
    tipo, esCliente, provisorio, paso, pasos, indice: pasos.indexOf(paso), datos, cliente, proveedor,
    puedeCliente, puedeProveedor, sinPermiso: !puedeCliente && !puedeProveedor,
    cambiarTipo: (t: TipoSocio) => { if (t === 'proveedor') cliente.cambiar('altaProvisoria', false); setTipo(t); setIndice(0) },
    cambiarComun, duplicado, bloqueadoPorCuit, cuitEnUso,
    erroresVisibles, siguiente, atras, irAlPaso, guardar, guardado, soltar,
    error: esCliente ? cliente.error : proveedor.error,
    guardando: esCliente ? cliente.guardando : proveedor.guardando,
  }
}
