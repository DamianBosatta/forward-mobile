import { useEffect, useRef, useState } from 'react'
import { useCreateSocio, useSocio, useUpdateSocio } from '@/libs/api-client/socios'
import { cuitEsValido } from '@/libs/reglas'
import { EmailDeSocioSchema } from '@/libs/validations/generated/reglas'
import { esError } from '@/core/api/errores'
import { expandirFilas, horaValida, validarFilas, type FilaHorario } from '@/core/utils/horario'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { sensiblesBloqueados } from '@/features/socios/lib/camposSensibles'
import { ERROR_CUIT_REQUERIDO, ERROR_EMAIL } from '@/features/clientes/lib/validarCliente'
import { condicionPagoParaEnviar, type TipoCondicionPago } from '@/core/utils/cliente'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'
import { condicionesDeCompraFaltantesDeAlta, CUIT_INVALIDO, DIA_DEL_MES_FALTANTE, PLAZO_FALTANTE, RAZON_SOCIAL_CORTA } from '../lib/proveedor'

export interface DatosProveedor {
  razonSocial: string
  cuit: string
  condicionIva: string
  telefono: string
  tipoPago: TipoCondicionPago
  /** Días o día del mes, según el tipo de condición. */
  plazo: string
  /** Alta y hoja por bloque (el formulario completo de edición devuelve estos cuatro como están). */
  direccion: string
  localidad: string
  nombreContacto: string
  email: string
  /** Franja de entrega en filas (días + desde/hasta); opcional. */
  franja: FilaHorario[]
}

export const ERROR_RAZON_SOCIAL_FALTA = 'Falta la razón social.'
export const FRANJA_INVALIDA = 'Revisá la franja de entrega: hay filas con errores.'
export type PuntoConErrorProveedor = 'razonSocial' | 'cuit' | 'pago' | 'email' | 'franja'
export type ErroresDelProveedor = Partial<Record<PuntoConErrorProveedor, string>>

const VACIO: DatosProveedor = {
  razonSocial: '', cuit: '', condicionIva: '', telefono: '', tipoPago: 'Contado', plazo: '',
  direccion: '', localidad: '', nombreContacto: '', email: '', franja: [],
}

/** Lo que el servidor rechazaría igual, dicho antes de mandar (X5). Null si está bien. */
function erroresDe(d: DatosProveedor, bloqueo: { razonSocial: boolean; cuit: boolean }, esAlta: boolean): ErroresDelProveedor {
  const e: ErroresDelProveedor = {}
  if (!bloqueo.razonSocial && d.razonSocial.trim().length < 3) e.razonSocial = esAlta && !d.razonSocial.trim() ? ERROR_RAZON_SOCIAL_FALTA : RAZON_SOCIAL_CORTA
  if (!bloqueo.cuit) {
    if (d.cuit.trim() && !cuitEsValido(d.cuit)) e.cuit = CUIT_INVALIDO
    // The web asks for the CUIT of every new socio (the provisional client is the only exception).
    else if (esAlta && !d.cuit.trim()) e.cuit = ERROR_CUIT_REQUERIDO
  }
  if (d.tipoPago !== 'Contado' && !(Number(d.plazo) > 0)) e.pago = d.tipoPago === 'DiaFijoDelMes' ? DIA_DEL_MES_FALTANTE : PLAZO_FALTANTE
  if (esAlta) {
    if (d.email.trim() && !EmailDeSocioSchema.safeParse(d.email.trim()).success) e.email = ERROR_EMAIL
    if (validarFilas(d.franja).some(f => f)) e.franja = FRANJA_INVALIDA
  }
  return e
}
const ORDEN: readonly PuntoConErrorProveedor[] = ['razonSocial', 'cuit', 'pago', 'email', 'franja']
const primero = (e: ErroresDelProveedor) => ORDEN.find(k => e[k])

/**
 * Alta y edición de un proveedor. Mismo endpoint que la web (`/socios-comerciales`, `tipoRaw: 1`) y
 * la misma regla de campos sensibles. La condición de pago viaja siempre (la web la exige a todo
 * proveedor). Lo que el formulario completo no edita (dirección, contacto, email, horario, franja de entrega)
 * se devuelve como está: el servidor pisa con lo que llegue. Las hojas por bloque (`bloque`) sí cambian
 * dirección, localidad, contacto y email.
 */
export function useProveedorForm(id: string | undefined, alGuardar: (id: string, faltantes?: string[]) => void, { bloque }: { bloque?: PasoDeEdicion } = {}) {
  const editando = !!id
  // Con `bloque` edita una hoja corta: llena y deja cambiar también dirección, localidad, contacto y email.
  const porBloque = editando && bloque !== undefined
  const esAdmin = useAuthStore(s => s.isAdmin())
  const { data: actual, isFetchedAfterMount, isSuccess, error: errorDeCarga, refetch } = useSocio(id ?? '', { fresco: true })
  const crear = useCreateSocio()
  const actualizar = useUpdateSocio()
  const [datos, setDatos] = useState<DatosProveedor>(VACIO)
  const [error, setError] = useState<string | null>(null)

  // Se llena UNA vez por proveedor, con el detalle traído al abrir: un refetch posterior no pisa lo tipeado.
  const llenadoDe = useRef<string | null>(null)
  const [cargado, setCargado] = useState(false)

  useEffect(() => {
    if (!editando || !actual || !isFetchedAfterMount || !isSuccess || llenadoDe.current === id) return
    llenadoDe.current = id ?? null
    const cp = actual.condicionPago
    setDatos({
      ...VACIO,
      razonSocial: actual.razonSocial ?? '',
      cuit: actual.cuit ?? '',
      condicionIva: actual.condicionIva ?? '',
      telefono: actual.telefono ?? '',
      tipoPago: cp?.tipo ?? 'Contado',
      plazo: String((cp?.tipo === 'DiaFijoDelMes' ? cp.diaDelMes : cp?.dias) ?? ''),
      ...(porBloque ? {
        direccion: actual.direccion ?? '',
        localidad: actual.localidad ?? '',
        nombreContacto: actual.nombreContacto ?? '',
        email: actual.email ?? '',
      } : {}),
    })
    setCargado(true)
  }, [editando, porBloque, actual, isFetchedAfterMount, isSuccess, id])

  const cambiar = <K extends keyof DatosProveedor>(campo: K, valor: DatosProveedor[K]) =>
    setDatos(d => ({ ...d, [campo]: valor }))

  const bloqueo = sensiblesBloqueados(esAdmin, editando, actual)

  /** En una hoja por bloque: lo que la persona cambió respecto de lo cargado. */
  const tocado = (campo: 'direccion' | 'localidad' | 'nombreContacto' | 'email') => porBloque && datos[campo] !== (actual?.[campo] ?? '')
  /** Al editar, el servidor pisa con lo que llegue: lo no tocado vuelve tal cual está guardado. */
  const alEditar = (campo: 'direccion' | 'nombreContacto' | 'email') => (tocado(campo) ? datos[campo].trim() : actual?.[campo] ?? '')

  const guardar = async (): Promise<PuntoConErrorProveedor | undefined> => {
    if (editando && !cargado) return
    setError(null)
    const errores = erroresDe(datos, bloqueo, !editando)
    // Un email viejo mal cargado no frena otro cambio: se revisa solo si se tocó.
    if (tocado('email') && datos.email.trim() && !EmailDeSocioSchema.safeParse(datos.email.trim()).success) errores.email = ERROR_EMAIL
    const punto = primero(errores)
    if (punto) { setError(errores[punto]!); return punto }
    const franjas = expandirFilas(datos.franja.map(f => ({ ...f, desde: horaValida(f.desde)!, hasta: horaValida(f.hasta)! })))
    const comun = {
      razonSocial: datos.razonSocial.trim(),
      cuit: datos.cuit.trim(),
      condicionIva: datos.condicionIva,
      telefono: datos.telefono.trim(),
      // Fuera de la hoja de pago, un proveedor sin condición cargada no recibe "Contado" sin que nadie lo elija.
      ...(porBloque && bloque !== 'pago' && !actual?.condicionPago ? {} : { condicionPago: condicionPagoParaEnviar(datos.tipoPago, datos.plazo) }),
      direccion: editando ? alEditar('direccion') : datos.direccion.trim(),
      nombreFantasia: actual?.nombreFantasia ?? '',
      nombreContacto: editando ? alEditar('nombreContacto') : datos.nombreContacto.trim(),
      email: editando ? alEditar('email') : datos.email.trim(),
      // Al editar, la localidad ausente es "no tocar" en el servidor.
      ...(editando && !tocado('localidad') ? {} : { localidad: datos.localidad.trim() }),
      horario: actual?.horario,
      franjaEntrega: editando ? actual?.franjaEntrega : franjas.length > 0 ? franjas : undefined,
    }
    try {
      if (editando && id) {
        await actualizar.mutateAsync({ ...comun, id })
        alGuardar(id)
      } else {
        const nuevoId = await crear.mutateAsync({ ...comun, tipoRaw: 1, saldoInicial: 0 })
        alGuardar(nuevoId, condicionesDeCompraFaltantesDeAlta(comun))
      }
    } catch (e) {
      setError(mensajeDelServidor(e, 'No se pudo guardar el proveedor.'))
      if (esError(e, 'SocioCuitEnUso')) return 'cuit'
    }
  }

  return {
    datos, cambiar, guardar, error, editando, bloqueo,
    /** Lo que falta o está mal en este momento (el alta por pasos decide con esto si deja avanzar). */
    erroresAhora: () => erroresDe(datos, bloqueo, !editando),
    cargando: editando && !cargado && !errorDeCarga,
    /** Al editar, el detalle no cargó: no se muestra el formulario (guardaría en blanco). */
    errorDeCarga: editando && !cargado && errorDeCarga ? mensajeDelServidor(errorDeCarga, 'No se pudo cargar el proveedor.') : null,
    reintentar: () => { void refetch() },
    guardando: crear.isPending || actualizar.isPending,
    guardado: editando ? actual : undefined,
  }
}
