import type { EventoCalendario, EventoDetalle, CrearEvento } from '@/libs/api-client/calendario'
import type { components } from '@/libs/api-client/generated/schema'
import type { ModulePermission } from '@/libs/api-client/types'
import type { AppCapability } from '@/features/auth/lib/capabilities'
import { permisosDesde } from '@/features/auth/lib/permisos'

export type TipoTarea = components['schemas']['TipoTarea']
export type EstadoTarea = components['schemas']['EstadoTarea']

/** Campos de tarea del contrato. Un evento que no es tarea no los manda, y un servidor viejo tampoco. */
export type CamposTarea = Pick<EventoCalendario, 'depositoNombre' | 'tipoTarea' | 'estadoTarea' | 'asignados'>

export type EventoConTarea = EventoCalendario
export type DetalleConTarea = EventoDetalle

/** Una tarea asignada a alguien (de entrega o de cobro, o general con responsables): se ve, no se edita desde mobile. */
export const esTareaAsignada = (e: CamposTarea) =>
  e.tipoTarea === 'EntregaPendiente' || e.tipoTarea === 'CobroPendiente' || (e.asignados?.length ?? 0) > 0

/** El cobro se ofrece mientras la tarea siga abierta. La tarea nunca mueve plata: el cobro va por el flujo de cobranza. */
export const cobroAbierto = (e: CamposTarea) =>
  e.tipoTarea === 'CobroPendiente' && (e.estadoTarea === 'Pendiente' || e.estadoTarea === 'EnCurso')

export const depositoDe = (e: CamposTarea) => e.depositoNombre?.trim() || 'Empresa'

export const TIPO_TAREA: Record<TipoTarea, string> = {
  General: 'Tarea',
  EntregaPendiente: 'Entrega pendiente',
  CobroPendiente: 'Cobro pendiente',
}

/** Los estados que ofrece la web, en su orden y con su texto. */
export const ESTADOS_DE_TAREA: { valor: EstadoTarea; texto: string }[] = [
  { valor: 'Pendiente', texto: 'Pendiente' },
  { valor: 'EnCurso', texto: 'En curso' },
  { valor: 'Hecha', texto: 'Hecha' },
  { valor: 'Cancelada', texto: 'Cancelada' },
]

// ── Tarea nueva (S5, S6): las mismas reglas de `core/domain/tarea.ts` de la web ──────────────

export const TIPOS_DE_TAREA: { value: TipoTarea; label: string }[] = [
  { value: 'General', label: 'Tarea' },
  { value: 'EntregaPendiente', label: 'Entrega' },
  { value: 'CobroPendiente', label: 'Cobro' },
]

/** Entrega y cobro se hacen sobre un cliente. */
export const pideCliente = (tipo: TipoTarea): boolean => tipo !== 'General'

/** Solo una tarea general se repite (el servidor responde 400 `TareaRecurrenteSoloGeneral`). */
export const sePuedeRepetir = (tipo: TipoTarea): boolean => tipo === 'General'

/** Las repeticiones que ofrece el teléfono; la web suma "cada N días/meses/años". */
export type RepeticionTarea = 'NoSeRepite' | 'Semanal' | 'Mensual' | 'Anual'

export interface FormularioTarea {
  tipoTarea: TipoTarea
  titulo: string
  detalle: string
  fecha: string
  repeticion: RepeticionTarea
  /** `''` = para mí. Solo se ofrece con `CAP_ASIGNAR_TAREAS`. */
  asignadoId: string
  /** Dirección de entrega del cliente (es como se lo muestra) y su id. */
  cliente: { id: string; direccion: string } | null
  /** Monto a cobrar, solo en un cobro; `''` = sin monto. */
  monto: string
}

export const tareaVacia = (dia: string): FormularioTarea => ({
  tipoTarea: 'General',
  titulo: '',
  detalle: '',
  fecha: dia,
  repeticion: 'NoSeRepite',
  asignadoId: '',
  cliente: null,
  monto: '',
})

/** El teclado numérico de es-AR escribe la coma decimal. */
const aNumero = (texto: string): number => Number(texto.trim().replace(',', '.'))

export type ErroresTarea = Partial<Record<'titulo' | 'cliente' | 'fecha' | 'monto', string>>

export function validarTarea(f: FormularioTarea): ErroresTarea {
  const errores: ErroresTarea = {}
  if (f.tipoTarea === 'General' && !f.titulo.trim()) errores.titulo = 'Poné un título.'
  if (pideCliente(f.tipoTarea) && !f.cliente) errores.cliente = 'Elegí un cliente.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha)) errores.fecha = 'Elegí la fecha.'
  if (f.tipoTarea === 'CobroPendiente' && f.monto.trim() !== '') {
    const m = aNumero(f.monto)
    if (!Number.isFinite(m) || m < 0) errores.monto = 'El monto no puede ser negativo.'
  }
  return errores
}

/** El título de una entrega o un cobro se arma con la dirección del cliente, como la web. */
const tituloDeTarea = (f: FormularioTarea): string =>
  f.tipoTarea === 'General' ? f.titulo.trim() : `${TIPO_TAREA[f.tipoTarea]}: ${f.cliente?.direccion ?? ''}`.trim()

/**
 * Lo que se manda al crear. Una tarea viaja siempre como evento manual, personal y sin aviso previo (si no, 400
 * `Validacion`). Sin asignado el servidor la deja para quien la crea. Se registra en el depósito de la sesión.
 */
export function aSolicitudDeTarea(f: FormularioTarea, depositoId: string): CrearEvento {
  const repite = sePuedeRepetir(f.tipoTarea) && f.repeticion !== 'NoSeRepite'
  const detalle = f.detalle.trim()
  return {
    tipo: 'Manual',
    titulo: tituloDeTarea(f),
    ...(detalle ? { descripcion: detalle } : {}),
    fechaInicio: f.fecha,
    visibilidad: 'Personal',
    avisarDiasAntes: 0,
    tipoTarea: f.tipoTarea,
    depositoId,
    ...(pideCliente(f.tipoTarea) && f.cliente ? { socioComercialId: f.cliente.id } : {}),
    ...(f.tipoTarea === 'CobroPendiente' && f.monto.trim() !== '' ? { montoEstimado: aNumero(f.monto) } : {}),
    ...(repite ? { recurrencia: { frecuencia: f.repeticion as Exclude<RepeticionTarea, 'NoSeRepite'>, intervalo: 1 } } : {}),
    ...(f.asignadoId ? { asignadosIds: [f.asignadoId] } : {}),
  }
}

/** ¿Puede encargarle la tarea a otra persona? Por capacidad, nunca por rol (X3); el servidor decide igual. */
export const puedeAsignarTareas = (permissions: ModulePermission[] | null | undefined): boolean =>
  permisosDesde(permissions).tiene('CAP_ASIGNAR_TAREAS' as AppCapability)
