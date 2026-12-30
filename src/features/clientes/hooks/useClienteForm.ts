import { useEffect, useRef, useState } from 'react'
import { useCreateSocio, useSocio, useUpdateSocio } from '@/libs/api-client/socios'
import type { SocioDetailDto } from '@/libs/api-client/types'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { esError } from '@/core/api/errores'
import { leerNumero, mostrarNumero } from '@/core/utils/numero'
import { agruparFranjas, franjasDeFilas, validarFilas, type FilaHorario } from '@/core/utils/horario'
import { sensiblesBloqueados } from '@/features/socios/lib/camposSensibles'
import { OtraPersonaLoCambio, conLoNoTocado, conflictosALeer, mismoValor, resolverConflictos, type CampoEnConflicto, type Elegidos } from '@/features/socios/lib/loNoTocado'
import { useSinConexionSinDatos } from '@/core/network/sinConexion'
import {
  filasCambiaron, filasDesdeDto, filasHaciaDto, hayErrores, validarFilas as validarCondiciones, type CondicionPagoClienteDto, type CondicionPagoDto, type FilaCondicion,
} from '../lib/condicionesPago'
import { LECTURA_DEL_CLIENTE } from '../lib/lecturaDelCliente'
import { validarCliente, type CampoConError, type ErroresDelCliente } from '../lib/validarCliente'

export interface DatosCliente {
  direccion: string
  nombreFantasia: string
  nombreContacto: string
  telefono: string
  razonSocial: string
  cuit: string
  condicionIva: string
  email: string
  /** Localidad o barrio, para armar el recorrido. */
  localidad: string
  /** Condiciones de pago habilitadas del cliente (exactamente una predeterminada); cada venta elige una. */
  condiciones: FilaCondicion[]
  /** Tope de crédito en pesos; vacío = sin tope. */
  tope: string
  /** Solo en el alta y con CAP_ADMINISTRAR_CUENTAS_CORRIENTES: deuda que ya tenía antes de entrar al sistema. */
  saldoInicial: string
  /** Solo en el alta: el cliente nace provisorio y se completan los datos después. */
  altaProvisoria: boolean
  /** Horario de entrega en filas (días + desde/hasta); al guardar se abre en una franja por día. */
  horario: FilaHorario[]
}

const CONDICION_INICIAL: FilaCondicion[] = [{ tipo: 'Contado', plazo: '', predeterminada: true }]
const VACIO: DatosCliente = {
  direccion: '', nombreFantasia: '', nombreContacto: '', telefono: '', razonSocial: '', cuit: '',
  condicionIva: '', email: '', localidad: '', condiciones: CONDICION_INICIAL, tope: '', saldoInicial: '', altaProvisoria: false, horario: [],
}
export const CONDICIONES_INVALIDAS = 'Revisá las condiciones de pago: hay filas con errores.'
/** Solo se lee si el formulario ya se cerró: abierto, se pregunta (`conflicto`). */
export const NO_SE_GUARDO_CLIENTE = 'No se guardó: otra persona cambió lo mismo. Abrí el cliente y revisá qué dato queda.'
export const DATOS_INVALIDOS = 'Revisá los datos marcados en rojo.'

/** La lista del servidor; un servidor sin la lista nueva trae solo `condicionPago`, que pasa a ser la única. */
function filasDelServidor(actual: { condicionesPagoCliente?: CondicionPagoClienteDto[] | null; condicionPago?: CondicionPagoDto }): FilaCondicion[] {
  if (actual.condicionesPagoCliente?.length) return filasDesdeDto(actual.condicionesPagoCliente)
  return filasDesdeDto([{ ...(actual.condicionPago ?? { tipo: 'Contado' as const }), predeterminada: true }])
}

/** El formulario tal como se llena con lo guardado. */
function datosDelServidor(actual: NonNullable<ReturnType<typeof useSocio>['data']>): DatosCliente {
  return {
    direccion: actual.direccion ?? '',
    nombreFantasia: actual.nombreFantasia ?? '',
    nombreContacto: actual.nombreContacto ?? '',
    telefono: actual.telefono ?? '',
    razonSocial: actual.razonSocial ?? '',
    cuit: actual.cuit ?? '',
    condicionIva: actual.condicionIva ?? '',
    email: actual.email ?? '',
    localidad: actual.localidad ?? '',
    condiciones: filasDelServidor(actual),
    saldoInicial: '',
    tope: actual.topeCredito != null ? mostrarNumero(actual.topeCredito) : '',
    altaProvisoria: false,
    horario: agruparFranjas(actual.horario),
  }
}

export const HORARIO_INVALIDO = 'Revisá el horario de entrega: hay filas con errores.'
export const TOPE_INVALIDO = 'Revisá el tope de crédito: va en pesos, sin signo.'

/**
 * El tope solo viaja si cambió (ausente = no tocar en el servidor; `monto: null` lo quita). Undefined si no
 * hay cambio; `error` si lo tipeado no es un número.
 */
function cambioDeTope(texto: string, actual: number | null | undefined): { topeCredito?: { monto: number | null } } | { error: string } {
  const monto = texto.trim() === '' ? null : leerNumero(texto)
  if (texto.trim() !== '' && monto === null) return { error: TOPE_INVALIDO }
  return monto === (actual ?? null) ? {} : { topeCredito: { monto } }
}

/**
 * Alta y edición de un cliente. Valida el servidor: si rechaza, se muestra su mensaje tal cual.
 * La condición de pago solo se manda con CAP_AUTORIZAR_VENTA; sin ella va ausente, que en el
 * servidor es "no tocar".
 */
export type DestinoAlGuardar = 'ficha' | 'vender'

/** Dónde hay que llevar la vista cuando el guardado no sale: un campo o una de las secciones con filas. */
export type PuntoConError = CampoConError | 'horario' | 'condiciones' | 'tope'

/** Los campos en el orden en que se ven en el formulario: el primero con error es adonde va la vista. */
const ORDEN_DE_CAMPOS: readonly CampoConError[] = ['direccion', 'localidad', 'nombreFantasia', 'cuit', 'razonSocial', 'nombreContacto', 'telefono', 'email', 'saldoInicial']
const primerCampoConError = (e: ErroresDelCliente) => ORDEN_DE_CAMPOS.find(campo => e[campo])

export function useClienteForm(id: string | undefined, alGuardar: (id: string, destino: DestinoAlGuardar) => void, { exigirLocalidad = false, alFallar }: { exigirLocalidad?: boolean; alFallar?: (mensaje: string) => void } = {}) {
  const editando = !!id
  const puedeCambiarPago = useAuthStore(s => s.hasCapability('CAP_AUTORIZAR_VENTA'))
  const puedeSaldoInicial = useAuthStore(s => s.hasCapability('CAP_ADMINISTRAR_CUENTAS_CORRIENTES'))
  const esAdmin = useAuthStore(s => s.isAdmin())
  const { data: actual, isFetchedAfterMount, isSuccess, error: errorDeCarga, refetch, fetchStatus } = useSocio(id ?? '', { fresco: true })
  const crear = useCreateSocio()
  const actualizar = useUpdateSocio()
  const [datos, setDatos] = useState<DatosCliente>(VACIO)
  const [error, setError] = useState<string | null>(null)
  const [intentoGuardar, setIntentoGuardar] = useState(false)
  // Lo que otra persona cambió a la vez: no se guardó nada, se elige qué queda y se sigue al mismo destino.
  const [conflicto, setConflicto] = useState<{ fresco: SocioDetailDto; campos: CampoEnConflicto<keyof DatosCliente>[]; destino: DestinoAlGuardar } | null>(null)
  // El formulario tal como se llenó: contra esto se decide qué tocó la persona.
  const cargados = useRef<DatosCliente>(VACIO)

  // Se llena UNA vez por cliente, con el detalle traído al abrir (si el refetch falló, el caché viejo no vale): un refetch posterior no pisa lo tipeado.
  const llenadoDe = useRef<string | null>(null)
  const [cargado, setCargado] = useState(false)

  useEffect(() => {
    if (!editando || !actual || !isFetchedAfterMount || !isSuccess || llenadoDe.current === id) return
    llenadoDe.current = id ?? null
    cargados.current = datosDelServidor(actual)
    setDatos(cargados.current)
    setCargado(true)
  }, [editando, actual, isFetchedAfterMount, isSuccess, id])

  // Con el guardado en curso o esperando señal no se cambia nada: ese cambio no viajaría y se perdería sin aviso.
  const cambiar = <K extends keyof DatosCliente>(campo: K, valor: DatosCliente[K]) => {
    if (!actualizar.isPending) setDatos(d => ({ ...d, [campo]: valor }))
  }

  /** Alta nueva y CUIT bloqueado según la misma regla que muestra el formulario (`bloqueo`). */
  const bloqueo = sensiblesBloqueados(esAdmin, editando, actual)
  const puedeEditarCondiciones = editando ? actual?.puedeEditarCondicionesPago === true : true
  const erroresDelCliente = (saldoInvalido: boolean, d: DatosCliente = datos): ErroresDelCliente =>
    // El servidor rechaza cualquier guardado con un email mal escrito, también el que ya estaba cargado.
    validarCliente({ ...d, saldoInicialInvalido: saldoInvalido }, { esAltaNueva: !editando, altaProvisoria: d.altaProvisoria, cuitEditable: !bloqueo.cuit, razonSocialEditable: !bloqueo.razonSocial, exigirLocalidad })

  /**
   * `escritos`: lo que hay en el formulario; `conocido`: lo último que se sabe del servidor.
   * `destino` solo cambia a dónde se va después de guardar: el pedido es el mismo.
   * Devuelve el primer punto con error si no se pudo ni intentar guardar (la pantalla lleva la vista hasta ahí).
   */
  const intentar = async (escritos: DatosCliente, destino: DestinoAlGuardar, conocido: SocioDetailDto | undefined): Promise<PuntoConError | undefined> => {
    if (editando && !cargado) return
    const punto = (p: PuntoConError, mensaje: string) => { setError(mensaje); return p }
    setError(null)
    setIntentoGuardar(true)
    // Se valida con lo último que se conoce; el pedido se arma recién al mandarlo, sobre lo guardado en ese momento.
    const conLoGuardado = (guardado: SocioDetailDto | undefined) => (editando && guardado ? conLoNoTocado(cargados.current, escritos, datosDelServidor(guardado)) : escritos)
    const aGuardar = conLoGuardado(conocido)
    // Un horario viejo con franjas pisadas no frena guardar otro dato: el servidor lo acepta y vuelve como estaba.
    const cambiaHorario = !editando || !mismoValor(escritos.horario, cargados.current.horario)
    if (cambiaHorario && validarFilas(escritos.horario).some(e => e)) return punto('horario', HORARIO_INVALIDO)
    // Alta: cualquiera que puede crear define las condiciones. Edición: solo con `puedeEditarCondicionesPago` y si cambiaron.
    const mandaCondiciones = puedeEditarCondiciones && (!editando || filasCambiaron(cargados.current.condiciones, escritos.condiciones))
    if (mandaCondiciones && hayErrores(validarCondiciones(escritos.condiciones))) return punto('condiciones', CONDICIONES_INVALIDAS)
    const saldo = !editando && puedeSaldoInicial ? (escritos.saldoInicial.trim() === '' ? 0 : leerNumero(escritos.saldoInicial)) : 0
    const erroresActuales = erroresDelCliente(saldo === null, aGuardar)
    const primero = primerCampoConError(erroresActuales)
    if (primero) return punto(primero, DATOS_INVALIDOS)
    // El tope lo fija solo quien autoriza ventas (el servidor lo exige): sin la capacidad no se manda.
    const topeValido = puedeCambiarPago ? cambioDeTope(aGuardar.tope, conocido?.topeCredito) : {}
    if ('error' in topeValido) return punto('tope', topeValido.error)
    const comunDe = (d: DatosCliente, guardado: SocioDetailDto | undefined) => {
      const tope = puedeCambiarPago ? cambioDeTope(d.tope, guardado?.topeCredito) : {}
      return {
        direccion: d.direccion.trim(),
        nombreFantasia: d.nombreFantasia.trim(),
        nombreContacto: d.nombreContacto.trim(),
        telefono: d.telefono.trim(),
        razonSocial: d.razonSocial.trim(),
        cuit: d.cuit.trim(),
        condicionIva: d.condicionIva,
        email: d.email.trim(),
        localidad: d.localidad.trim(),
        ...(mandaCondiciones ? { condicionesPagoCliente: filasHaciaDto(escritos.condiciones) } : {}),
        ...('error' in tope ? {} : tope),
      }
    }
    try {
      if (editando && id) {
        await actualizar.mutateAsync({ id, armar: guardado => {
          // Lo que no se manda (condiciones o tope sin permiso, o el tope que el servidor tapa) no se puede pisar.
          const campos = conflictosALeer(cargados.current, escritos, datosDelServidor(guardado), LECTURA_DEL_CLIENTE)
            .filter(({ campo }) => (campo === 'condiciones' ? mandaCondiciones : campo !== 'tope' || puedeCambiarPago))
          if (campos.length > 0) throw new OtraPersonaLoCambio(guardado, campos)
          const d = conLoGuardado(guardado)
          const franjas = franjasDeFilas(d.horario)
          // El servidor pisa el horario con lo que llegue: sin filas se devuelve el actual si ya estaba vacío, y [] si se quitaron todas.
          return { ...comunDe(d, guardado), horario: franjas.length > 0 || (guardado.horario?.length ?? 0) > 0 ? franjas : guardado.horario }
        } })
        alGuardar(id, destino)
      } else {
        const franjas = franjasDeFilas(escritos.horario)
        alGuardar(await crear.mutateAsync({ ...comunDe(escritos, undefined), ...(franjas.length > 0 ? { horario: franjas } : {}), tipoRaw: 0, altaProvisoria: escritos.altaProvisoria, saldoInicial: saldo ?? 0 }), destino)
      }
    } catch (e) {
      if (e instanceof OtraPersonaLoCambio) {
        setConflicto({ fresco: e.fresco, campos: e.campos, destino })
        alFallar?.(NO_SE_GUARDO_CLIENTE)
        return
      }
      const mensaje = mensajeDelServidor(e, 'No se pudo guardar el cliente.')
      setError(mensaje)
      alFallar?.(mensaje)
      // Someone loaded the same CUIT between the lookup and the save: the wizard takes the user back to the CUIT.
      if (esError(e, 'SocioCuitEnUso')) return 'cuit'
    }
  }

  const guardar = (destino: DestinoAlGuardar = 'ficha') => intentar(datos, destino, actual)

  /** Lo elegido para cada campo: se guarda sobre lo que se acaba de leer. Si alguien lo cambió otra vez, vuelve a preguntar. */
  const resolver = async (elegidos: Elegidos<keyof DatosCliente>): Promise<PuntoConError | undefined> => {
    if (!conflicto) return
    const r = resolverConflictos(cargados.current, datos, datosDelServidor(conflicto.fresco), elegidos)
    cargados.current = r.cargado
    setDatos(r.datos)
    setConflicto(null)
    return intentar(r.datos, conflicto.destino, conflicto.fresco)
  }

  const sinConexion = useSinConexionSinDatos({ data: cargado || !editando ? datos : undefined, fetchStatus })

  return {
    datos, cambiar, guardar, error,
    /** Otra persona cambió lo mismo: qué datos, para elegir cuál queda. Cerrarlo deja el formulario como estaba. */
    conflicto: conflicto?.campos ?? null, resolver, cerrarConflicto: () => setConflicto(null),
    intentoGuardar, editando, puedeCambiarPago, puedeSaldoInicial, puedeEditarCondiciones, bloqueo,
    /** Lo que falta o está mal; se muestra en cada campo recién después del primer intento de guardar. */
    /** Lo mismo que `errores`, pero siempre: el alta por pasos decide con esto si deja avanzar. */
    erroresAhora: () => erroresDelCliente(datos.saldoInicial.trim() !== '' && leerNumero(datos.saldoInicial) === null),
    errores: intentoGuardar ? erroresDelCliente(datos.saldoInicial.trim() !== '' && leerNumero(datos.saldoInicial) === null) : ({} as ErroresDelCliente),
    erroresCondiciones: intentoGuardar && puedeEditarCondiciones ? validarCondiciones(datos.condiciones) : [],
    cargando: editando && !cargado && !errorDeCarga,
    /** Al editar, el detalle no cargó: no se muestra el formulario (guardaría en blanco). */
    errorDeCarga: editando && !cargado && errorDeCarga ? mensajeDelServidor(errorDeCarga, 'No se pudo cargar el cliente.') : null,
    reintentar: () => { void refetch() },
    guardando: crear.isPending || actualizar.isPending,
    /** El guardado está en pausa: sale solo cuando vuelva la señal. */
    enPausa: actualizar.isPaused,
    /** Al editar, sin señal y sin el detalle: no hay nada que mostrar. */
    sinConexion,
    /** El detalle tal como está guardado: de ahí sale qué campos sensibles ya tienen valor (y se bloquean). */
    guardado: editando ? actual : undefined,
  }
}
