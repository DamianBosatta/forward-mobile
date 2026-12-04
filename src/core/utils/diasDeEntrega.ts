/**
 * Los días de la semana con entregas (`GET /Configuracion/dias-entrega`), en un solo lugar (MF-02, auditoría 10):
 * la tira de la venta, el calendario y la preparación de pedidos preguntaban lo mismo con tres copias de la lista.
 * Los feriados y el cálculo de la fecha propuesta siguen en `features/venta-nueva/lib/calendario.ts`.
 */
export interface DiasDeEntrega { lunes?: boolean; martes?: boolean; miercoles?: boolean; jueves?: boolean; viernes?: boolean; sabado?: boolean; domingo?: boolean }

/** Indexada por el día de la semana de `Date` (0 domingo). */
export const CLAVES_DE_SEMANA = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'] as const

/** El día de la semana (0 domingo … 6 sábado) está habilitado para entregas; un día sin dato cuenta como no habilitado. */
export const diaDeSemanaHabilitado = (dias: DiasDeEntrega, diaSemana: number): boolean => dias[CLAVES_DE_SEMANA[diaSemana]] === true
