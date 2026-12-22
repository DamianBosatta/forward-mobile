import { format, formatDistanceToNow, isValid, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

/**
 * Convierte un string de fecha (generalmente UTC del backend) a un objeto Date seguro.
 * Si la fecha no es válida, devuelve null.
 */
export function parseDateSafe(dateString: string | null | undefined): Date | null {
  if (!dateString) return null;
  const parsed = parseISO(dateString);
  return isValid(parsed) ? parsed : null;
}

/**
 * Formatea una fecha con el calendario y el reloj de Argentina, sin importar el huso del teléfono (X9).
 * Con offset (Z, ±hh:mm) es un instante y se convierte a hora argentina; sin offset se muestra tal cual está escrita.
 * Formato por defecto: dd/MM/yyyy HH:mm
 */
export function formatToLocalTime(dateString: string | null | undefined, formatStr: string = 'dd/MM/yyyy HH:mm'): string {
  const date = parseDateSafe(dateString);
  if (!date) return 'Sin registro';

  const p = diaCalendarioSinOffset(dateString) ?? partesArgentina(date.getTime());
  // Fecha con los campos de pared de Argentina en el huso del dispositivo: format los lee sin volver a convertir.
  return format(new Date(p.anio, p.mes, p.dia, p.hora, p.minuto), formatStr, { locale: es });
}

export type OpcionesTiempoRelativo = {
  /** Variante corta: "Recién", "Hace 6 min", "Hace 1 h", "Ayer", "Hace 3 días". Calendario argentino (X9). */
  corto?: boolean;
  /** Instante de referencia en ms; por defecto, ahora (para tests). */
  ahoraMs?: number;
};

/**
 * Devuelve un formato amigable y relativo como "hace 5 minutos".
 * Con `{ corto: true }`: "Recién", "Hace 6 min", "Hace 1 h", "Ayer", "Hace 3 días".
 */
export function formatRelativeTime(dateString: string | null | undefined, opciones?: OpcionesTiempoRelativo): string {
  const date = parseDateSafe(dateString);
  if (!date) return 'Sin registro';

  if (opciones?.corto) return tiempoRelativoCorto(date.getTime(), opciones.ahoraMs ?? Date.now());
  return formatDistanceToNow(date, { addSuffix: true, locale: es });
}

function diasCalendarioArgentina(ms: number): number {
  const p = partesArgentina(ms);
  return Math.floor(Date.UTC(p.anio, p.mes, p.dia) / MS_POR_DIA);
}

function tiempoRelativoCorto(ms: number, ahoraMs: number): string {
  const diff = ahoraMs - ms;
  if (diff < MS_POR_MINUTO) return 'Recién';
  const dias = diasCalendarioArgentina(ahoraMs) - diasCalendarioArgentina(ms);
  if (dias === 0 && diff < MS_POR_DIA) {
    return diff < MS_POR_HORA ? `Hace ${Math.floor(diff / MS_POR_MINUTO)} min` : `Hace ${Math.floor(diff / MS_POR_HORA)} h`;
  }
  if (dias <= 1) return diff < MS_POR_HORA ? `Hace ${Math.floor(diff / MS_POR_MINUTO)} min` : 'Ayer';
  return `Hace ${dias} días`;
}

/**
 * Formato específico para sólo mostrar la fecha "dd/MM/yyyy"
 */
export function formatToLocalDate(dateString: string | null | undefined): string {
  return formatToLocalTime(dateString, 'dd/MM/yyyy');
}

const MS_POR_MINUTO = 60 * 1000;
const MS_POR_HORA = 60 * MS_POR_MINUTO;
const MS_POR_DIA = 24 * MS_POR_HORA;

/** Argentina no tiene horario de verano: UTC-3 fijo. No se usa Intl (Hermes no garantiza timeZone). */
const OFFSET_ARGENTINA_MS = -3 * 60 * 60 * 1000;

export type PartesArgentina = { anio: number; mes: number; dia: number; diaSemana: number; hora: number; minuto: number };

/** Calendario y reloj de Argentina para un instante, sin importar el huso del teléfono. mes: 0-11. */
export function partesArgentina(ms: number): PartesArgentina {
  const d = new Date(ms + OFFSET_ARGENTINA_MS);
  return {
    anio: d.getUTCFullYear(),
    mes: d.getUTCMonth(),
    dia: d.getUTCDate(),
    diaSemana: d.getUTCDay(),
    hora: d.getUTCHours(),
    minuto: d.getUTCMinutes(),
  };
}

/** Día calendario argentino de un instante como YYYY-MM-DD (el que interpreta el servidor). */
export function diaArgentina(ms: number): string {
  const p = partesArgentina(ms);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${p.anio}-${dos(p.mes + 1)}-${dos(p.dia)}`;
}

const SIN_OFFSET = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/;

/**
 * Business calendar day (and clock, when written) in an offset-less string ("2026-10-22" or
 * "2026-10-22T09:15:00"), read as written: it is not an instant, so the device time zone must not move it (X9).
 * Without a time part hora and minuto are 0. Null when the string has an offset (Z, ±hh:mm) or is not a date;
 * those are instants and go through `partesArgentina`. mes: 0-11.
 */
export function diaCalendarioSinOffset(texto: string | null | undefined): Pick<PartesArgentina, 'anio' | 'mes' | 'dia' | 'hora' | 'minuto'> | null {
  const m = texto ? SIN_OFFSET.exec(texto.trim()) : null;
  if (!m) return null;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const [hora, minuto] = [Number(m[4] ?? 0), Number(m[5] ?? 0)];
  const d = new Date(Date.UTC(anio, mes, dia));
  const diaValido = d.getUTCMonth() === mes && d.getUTCDate() === dia;
  return diaValido && hora < 24 && minuto < 60 ? { anio, mes, dia, hora, minuto } : null;
}


/** Milisegundos hasta la próxima 00:00 de Argentina (a las 00:00:00 exactas falta un día entero). */
export function msHastaProximaMedianocheArgentina(nowMs: number): number {
  const enDia = (((nowMs + OFFSET_ARGENTINA_MS) % MS_POR_DIA) + MS_POR_DIA) % MS_POR_DIA;
  return MS_POR_DIA - enDia;
}

/** "aaaa-mm-dd" (or an ISO datetime, time part ignored) → "dd/mm/aaaa". Calendar date, no timezone conversion. */
export const ddmmaaaa = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** Today's Argentina calendar day as "dd/mm/aaaa". */
export const hoyTexto = () => ddmmaaaa(diaArgentina(Date.now()))

const SEMANA_CORTA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const SOLO_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 'diaMes' → "17 oct"; 'semanaDiaMes' → "lun 9/11". */
export type EstiloFechaCorta = 'diaMes' | 'semanaDiaMes';

/**
 * La fecha corta de la app (P15). Un día de negocio ("2026-10-17") se lee como está escrito, sin pasar por un instante,
 * para que el huso del teléfono no lo corra (X9); un instante (con hora) se lee en el calendario argentino.
 * Cadena vacía si no hay una fecha válida.
 */
export function fechaCorta(valor: string | null | undefined, estilo: EstiloFechaCorta = 'diaMes'): string {
  if (!valor) return '';
  let anio: number, mes: number, dia: number, diaSemana: number;
  const solo = SOLO_DIA.exec(valor);
  if (solo) {
    [anio, mes, dia] = [Number(solo[1]), Number(solo[2]) - 1, Number(solo[3])];
    diaSemana = new Date(Date.UTC(anio, mes, dia)).getUTCDay();
  } else {
    const ms = Date.parse(valor);
    if (Number.isNaN(ms)) return '';
    ({ anio, mes, dia, diaSemana } = partesArgentina(ms));
  }
  if (!anio || mes < 0 || !dia) return '';
  if (estilo === 'semanaDiaMes') return `${SEMANA_CORTA[diaSemana]} ${dia}/${mes + 1}`;
  return format(new Date(anio, mes, dia), 'd MMM', { locale: es });
}

/** Cuánto pueden diferir la hora del teléfono y la del servidor sin tomarse por un reloj mal puesto. */
export const TOLERANCIA_RELOJ_MS = 2 * 60_000
