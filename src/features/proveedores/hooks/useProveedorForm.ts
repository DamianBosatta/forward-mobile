import { useEffect, useRef, useState } from 'react'
import { useCreateSocio, useSocio, useUpdateSocio } from '@/libs/api-client/socios'
import type { SocioDetailDto } from '@/libs/api-client/types'
import { cuitEsValido } from '@/libs/reglas'
import { EmailDeSocioSchema } from '@/libs/validations/generated/reglas'
import { esError } from '@/core/api/errores'
import { franjasDeFilas, validarFilas, type FilaHorario } from '@/core/utils/horario'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { sensiblesBloqueados } from '@/features/socios/lib/camposSensibles'
import { OtraPersonaLoCambio, conLoNoTocado, conflictosALeer, mismoValor, resolverConflictos, type CampoEnConflicto, type Elegidos } from '@/features/socios/lib/loNoTocado'
import { useSinConexionSinDatos } from '@/core/network/sinConexion'
import { ERROR_CUIT_REQUERIDO, ERROR_EMAIL } from '@/features/clientes/lib/validarCliente'
import { condicionPagoParaEnviar, type TipoCondicionPago } from '@/core/utils/cliente'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'
import { LECTURA_DEL_PROVEEDOR, aEditar, conPago, type DatosConPago } from '../lib/lecturaDelProveedor'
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
/** Solo se lee si el formulario ya se cerró: abierto, se pregunta (`conflicto`). */
export const NO_SE_GUARDO_PROVEEDOR = 'No se guardó: otra persona cambió lo mismo. Abrí el proveedor y revisá qué dato queda.'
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

/** El formulario tal como se llena con lo guardado; dirección, localidad, contacto y email solo en las hojas. */
function datosDelServidor(actual: NonNullable<ReturnType<typeof useSocio>['data']>, porBloque: boolean): DatosProveedor {
  const cp = actual.condicionPago
  return {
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
  }
}

/**
 * Alta y edición de un proveedor. Mismo endpoint que la web (`/socios-comerciales`, `tipoRaw: 1`) y
 * la misma regla de campos sensibles. La condición de pago viaja siempre (la web la exige a todo
 * proveedor). Lo que el formulario completo no edita (dirección, contacto, email, horario, franja de entrega)
 * se devuelve como está: el servidor pisa con lo que llegue. Las hojas por bloque (`bloque`) sí cambian
 * dirección, localidad, contacto y email.
 */
export function useProveedorForm(id: string | undefined, alGuardar: (id: string, faltantes?: string[]) => void, { bloque, alFallar }: { bloque?: PasoDeEdicion; alFallar?: (mensaje: string) => void } = {}) {
  const editando = !!id
  // Con `bloque` edita una hoja corta: llena y deja cambiar también dirección, localidad, contacto y email.
  const porBloque = editando && bloque !== undefined
  const esAdmin = useAuthStore(s => s.isAdmin())
  const { data: actual, isFetchedAfterMount, isSuccess, error: errorDeCarga, refetch, fetchStatus } = useSocio(id ?? '', { fresco: true })
  const crear = useCreateSocio()
  const actualizar = useUpdateSocio()
  const [datos, setDatos] = useState<DatosProveedor>(VACIO)
  const [error, setError] = useState<string | null>(null)
  // Lo que otra persona cambió a la vez: no se guardó nada, se elige qué queda.
  const [conflicto, setConflicto] = useState<{ fresco: SocioDetailDto; campos: CampoEnConflicto<keyof DatosConPago>[] } | null>(null)

  // Se llena UNA vez por proveedor, con el detalle traído al abrir: un refetch posterior no pisa lo tipeado.
  const llenadoDe = useRef<string | null>(null)
  const [cargado, setCargado] = useState(false)
  // El formulario tal como se llenó: contra esto se decide qué tocó la persona.
  const cargados = useRef<DatosProveedor>(VACIO)

  useEffect(() => {
    if (!editando || !actual || !isFetchedAfterMount || !isSuccess || llenadoDe.current === id) return
    llenadoDe.current = id ?? null
    cargados.current = datosDelServidor(actual, porBloque)
    setDatos(cargados.current)
    setCargado(true)
  }, [editando, porBloque, actual, isFetchedAfterMount, isSuccess, id])

  // Con el guardado en curso o esperando señal no se cambia nada: ese cambio no viajaría y se perdería sin aviso.
  const cambiar = <K extends keyof DatosProveedor>(campo: K, valor: DatosProveedor[K]) => {
    if (!actualizar.isPending) setDatos(d => ({ ...d, [campo]: valor }))
  }

  const bloqueo = sensiblesBloqueados(esAdmin, editando, actual)

  /** `escritos`: lo que hay en el formulario; `conocido`: lo último que se sabe del servidor. */
  const intentar = async (escritos: DatosProveedor, conocido: SocioDetailDto | undefined): Promise<PuntoConErrorProveedor | undefined> => {
    if (editando && !cargado) return
    setError(null)
    /** En una hoja por bloque: lo que la persona cambió respecto de lo cargado. */
    const tocado = (campo: 'direccion' | 'localidad' | 'nombreContacto' | 'email') => porBloque && !mismoValor(escritos[campo], cargados.current[campo])
    /** Al editar, el servidor pisa con lo que llegue: lo no tocado vuelve tal cual está guardado. */
    const alEditar = (campo: 'direccion' | 'nombreContacto' | 'email', guardado: SocioDetailDto | undefined) => (tocado(campo) ? escritos[campo].trim() : guardado?.[campo] ?? '')
    // Lo que se manda: lo tocado, y para el resto lo guardado en ese momento. Tipo y plazo son una sola condición.
    const conLoGuardado = (guardado: SocioDetailDto | undefined): DatosProveedor => {
      if (!editando || !guardado) return escritos
      return aEditar(conLoNoTocado(conPago(cargados.current), conPago(escritos), conPago(datosDelServidor(guardado, porBloque))))
    }
    // Se valida con lo último que se conoce; el pedido se arma recién al mandarlo.
    const errores = erroresDe(conLoGuardado(conocido), bloqueo, !editando)
    // El servidor rechaza cualquier guardado con un email mal escrito, también el que ya estaba cargado.
    const email = (editando ? alEditar('email', conocido) : escritos.email).trim()
    if (email && !EmailDeSocioSchema.safeParse(email).success) errores.email = ERROR_EMAIL
    const punto = primero(errores)
    if (punto) { setError(errores[punto]!); return punto }
    const franjas = franjasDeFilas(escritos.franja)
    const pedido = (guardado: SocioDetailDto | undefined) => {
      const d = conLoGuardado(guardado)
      return {
        razonSocial: d.razonSocial.trim(),
        cuit: d.cuit.trim(),
        condicionIva: d.condicionIva,
        telefono: d.telefono.trim(),
        // Fuera de la hoja de pago, un proveedor sin condición cargada no recibe "Contado" sin que nadie lo elija.
        ...(porBloque && bloque !== 'pago' && !guardado?.condicionPago ? {} : { condicionPago: condicionPagoParaEnviar(d.tipoPago, d.plazo) }),
        direccion: editando ? alEditar('direccion', guardado) : escritos.direccion.trim(),
        nombreFantasia: guardado?.nombreFantasia ?? '',
        nombreContacto: editando ? alEditar('nombreContacto', guardado) : escritos.nombreContacto.trim(),
        email: editando ? alEditar('email', guardado) : escritos.email.trim(),
        // Al editar, la localidad ausente es "no tocar" en el servidor.
        ...(editando && !tocado('localidad') ? {} : { localidad: escritos.localidad.trim() }),
        horario: guardado?.horario,
        franjaEntrega: editando ? guardado?.franjaEntrega : franjas.length > 0 ? franjas : undefined,
      }
    }
    try {
      if (editando && id) {
        await actualizar.mutateAsync({ id, armar: guardado => {
          const campos = conflictosALeer(conPago(cargados.current), conPago(escritos), conPago(datosDelServidor(guardado, porBloque)), LECTURA_DEL_PROVEEDOR)
          if (campos.length > 0) throw new OtraPersonaLoCambio(guardado, campos)
          return pedido(guardado)
        } })
        alGuardar(id)
      } else {
        const comun = pedido(undefined)
        const nuevoId = await crear.mutateAsync({ ...comun, tipoRaw: 1, saldoInicial: 0 })
        alGuardar(nuevoId, condicionesDeCompraFaltantesDeAlta(comun))
      }
    } catch (e) {
      if (e instanceof OtraPersonaLoCambio) {
        setConflicto({ fresco: e.fresco, campos: e.campos })
        alFallar?.(NO_SE_GUARDO_PROVEEDOR)
        return
      }
      const mensaje = mensajeDelServidor(e, 'No se pudo guardar el proveedor.')
      setError(mensaje)
      alFallar?.(mensaje)
      if (esError(e, 'SocioCuitEnUso')) return 'cuit'
    }
  }

  const guardar = () => intentar(datos, actual)

  /** Lo elegido para cada campo: se guarda sobre lo que se acaba de leer. Si alguien lo cambió otra vez, vuelve a preguntar. */
  const resolver = async (elegidos: Elegidos<keyof DatosConPago>): Promise<PuntoConErrorProveedor | undefined> => {
    if (!conflicto) return
    const r = resolverConflictos(conPago(cargados.current), conPago(datos), conPago(datosDelServidor(conflicto.fresco, porBloque)), elegidos)
    cargados.current = aEditar(r.cargado)
    const resueltos = aEditar(r.datos)
    setDatos(resueltos)
    setConflicto(null)
    return intentar(resueltos, conflicto.fresco)
  }

  const sinConexion = useSinConexionSinDatos({ data: cargado || !editando ? datos : undefined, fetchStatus })

  return {
    datos, cambiar, guardar, error, editando, bloqueo,
    /** Otra persona cambió lo mismo: qué datos, para elegir cuál queda. Cerrarlo deja el formulario como estaba. */
    conflicto: conflicto?.campos ?? null, resolver, cerrarConflicto: () => setConflicto(null),
    /** Lo que falta o está mal en este momento (el alta por pasos decide con esto si deja avanzar). */
    erroresAhora: () => erroresDe(datos, bloqueo, !editando),
    cargando: editando && !cargado && !errorDeCarga,
    /** Al editar, el detalle no cargó: no se muestra el formulario (guardaría en blanco). */
    errorDeCarga: editando && !cargado && errorDeCarga ? mensajeDelServidor(errorDeCarga, 'No se pudo cargar el proveedor.') : null,
    reintentar: () => { void refetch() },
    guardando: crear.isPending || actualizar.isPending,
    /** El guardado está en pausa: sale solo cuando vuelva la señal. */
    enPausa: actualizar.isPaused,
    /** Al editar, sin señal y sin el detalle: no hay nada que mostrar. */
    sinConexion,
    guardado: editando ? actual : undefined,
  }
}
