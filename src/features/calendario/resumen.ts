import type { EventoCalendario } from '@/libs/api-client/calendario'
import type { Deposito } from '@/libs/api-client/types'
import { ESTILO_ESTADO, etiquetaDeEstado, TIPO, type TonoDePunto } from './presentacion'
import { depositoDe, ESTADOS_DE_TAREA, TIPO_TAREA, type EstadoTarea, type TipoTarea } from './tarea'

/**
 * Lo que dice cada evento en la semana, el mes, el día y la agenda: espejo de la web
 * (forward-frontend/apps/web/src/features/calendario/core/domain/resumen-evento.ts y depositos.ts).
 */
export type ClaseDeEvento = 'tarea' | 'entrega' | 'cobro' | 'empresa'

export interface ResumenDeEvento {
  clase: ClaseDeEvento
  /** En singular: lo que es este evento, no el nombre del filtro. */
  tipo: string
  estado: string
  tono: TonoDePunto
  /** A quién se le encargó, o null si no es de nadie en particular. */
  para: string | null
  /** Cliente de un evento manual; null en las tareas, donde el socio puede ser un proveedor. */
  cliente: string | null
  /** De dónde es: su depósito o "Empresa". Un recordatorio privado dice "Solo vos". */
  lugar: string
  /** Un evento omitido (cancelado) o una tarea cerrada se tacha, como en la web. */
  tachado: boolean
  /** Tarea Hecha o Cancelada: fondo apagado y al final del día (maqueta #2 de la tanda del 13-12). */
  cerrada: boolean
  /** Solo la Hecha lleva el check gris; la Cancelada no. */
  conCheck: boolean
}

const CLASE_DE_TAREA: Record<TipoTarea, ClaseDeEvento> = { General: 'tarea', EntregaPendiente: 'entrega', CobroPendiente: 'cobro' }

/** El punto de cada estado de tarea (la web, `PUNTO_ESTADO_TAREA`: info = en curso; la hecha y la cancelada van en gris porque están cerradas). */
const TONO_ESTADO_TAREA: Record<EstadoTarea, TonoDePunto> = { Pendiente: 'warning', EnCurso: 'info', Hecha: 'textSecondary', Cancelada: 'textSecondary' }
const TEXTO_ESTADO_TAREA = Object.fromEntries(ESTADOS_DE_TAREA.map((e) => [e.valor, e.texto])) as Record<EstadoTarea, string>

function tipoDe(e: EventoCalendario): string {
  if (e.tipoTarea) return TIPO_TAREA[e.tipoTarea]
  return e.tipo === 'Manual' ? 'Evento' : TIPO[e.tipo]
}

/**
 * Una tarea muestra su propio estado, no el del evento (una tarea hecha no está "Pagada"), salvo que esté vencida y
 * siga abierta: entonces dice "Vencido".
 */
export function resumenDeEvento(e: EventoCalendario): ResumenDeEvento {
  const nombres = (e.asignados ?? []).flatMap((a) => (a.nombre ? [a.nombre] : []))
  const abierta = e.estadoTarea === 'Pendiente' || e.estadoTarea === 'EnCurso'
  const deTarea = e.estadoTarea && !(abierta && e.estado === 'Vencido') ? e.estadoTarea : null
  const cerrada = deTarea === 'Hecha' || deTarea === 'Cancelada'
  const estilo = ESTILO_ESTADO[e.estado] ?? ESTILO_ESTADO.Pendiente
  return {
    clase: e.tipoTarea ? CLASE_DE_TAREA[e.tipoTarea] : 'empresa',
    tipo: tipoDe(e),
    estado: deTarea ? TEXTO_ESTADO_TAREA[deTarea] : etiquetaDeEstado(e),
    tono: deTarea ? TONO_ESTADO_TAREA[deTarea] : estilo.tono,
    para: nombres.length > 0 ? nombres.join(', ') : null,
    cliente: e.origen === 'Manual' && !e.tipoTarea ? (e.socioNombre ?? null) : null,
    // El servidor manda el dueño solo en los eventos personales.
    lugar: e.propietarioId ? 'Solo vos' : depositoDe(e),
    tachado: cerrada || (!deTarea && e.estado === 'Cancelado'),
    cerrada,
    conCheck: deTarea === 'Hecha',
  }
}

/** "09:30" aunque el servidor mande segundos; vacío si el evento no tiene hora. */
export const horaDeEvento = (e: Pick<EventoCalendario, 'hora'>) => (e.hora ? e.hora.slice(0, 5) : '')

/** Una tarea Hecha o Cancelada está cerrada: no necesita acción. */
export const estaCerrada = (e: EventoCalendario) => e.estadoTarea === 'Hecha' || e.estadoTarea === 'Cancelada'

/** Agrupa por día (YYYY-MM-DD), con los eventos de cada día ordenados por título y las tareas cerradas al final. */
export function agruparPorDia(eventos: readonly EventoCalendario[]): Map<string, EventoCalendario[]> {
  const porDia = new Map<string, EventoCalendario[]>()
  for (const e of eventos) {
    const dia = e.fecha.slice(0, 10)
    const lista = porDia.get(dia)
    if (lista) lista.push(e)
    else porDia.set(dia, [e])
  }
  for (const lista of porDia.values()) lista.sort((a, b) => Number(estaCerrada(a)) - Number(estaCerrada(b)) || a.titulo.localeCompare(b.titulo, 'es'))
  return porDia
}

/** Valor del filtro "Empresa": todos los depósitos y lo que no es de ninguno. */
export const TODA_LA_EMPRESA = ''

/**
 * "Empresa" y cada depósito activo por su nombre, tenga o no eventos. La lista exige permiso de Stock: sin ella quedan
 * los depósitos presentes en los eventos.
 */
export function opcionesDeDeposito(
  eventos: readonly EventoCalendario[],
  lista: readonly Pick<Deposito, 'id' | 'nombre' | 'activo'>[] = [],
): { valor: string; etiqueta: string }[] {
  const porId = new Map<string, string>()
  for (const e of eventos) if (e.depositoId) porId.set(e.depositoId, depositoDe(e))
  for (const d of lista) if (d.id && d.activo !== false) porId.set(d.id, d.nombre ?? 'Sin nombre')
  const depositos = [...porId].map(([valor, etiqueta]) => ({ valor, etiqueta }))
  depositos.sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'))
  return [{ valor: TODA_LA_EMPRESA, etiqueta: 'Empresa' }, ...depositos]
}

export function filtrarPorDeposito(eventos: readonly EventoCalendario[], valor: string): EventoCalendario[] {
  if (valor === TODA_LA_EMPRESA) return [...eventos]
  return eventos.filter((e) => e.depositoId === valor)
}
