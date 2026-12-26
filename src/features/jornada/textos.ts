/**
 * Todos los textos de la jornada del vendedor (maqueta aprobada `maquetas-jornada-vendedores`, secciones 1 a 4).
 *
 * De la ubicación se dice que se guarda durante la jornada, también con la app cerrada o la pantalla apagada (Google Play
 * pide avisarlo antes del permiso). La maqueta agregaba "cada 5 minutos"; no va, porque el intervalo puede ser otro
 * mientras la jornada está en curso y el texto sería falso.
 */

/** Said before asking for location, for the workday and for the trip. */
export const TAMBIEN_SIN_MIRAR = 'también con la app cerrada o la pantalla apagada'
const REQUISITO = 'Para vender y cobrar tenés que iniciar la jornada.'
const NO_OBLIGATORIA = 'La ubicación no es obligatoria: si no la activás, trabajás igual.'
const registro = (horaDeCierre: string) =>
  `la jornada esté abierta se guarda tu ubicación, ${TAMBIEN_SIN_MIRAR}, hasta que la cierres o hasta las ${horaDeCierre}.`

export const TEXTOS = {
  inicio: {
    explicacion: (horaDeCierre: string) => `Mientras ${registro(horaDeCierre)}`,
    condicion: `${REQUISITO} ${NO_OBLIGATORIA}`,
    noObligatoria: NO_OBLIGATORIA,
    iniciar: 'Iniciar jornada',
    soloConsultar: 'Ahora no, solo consultar',
  },
  exigida: {
    titulo: 'Iniciá la jornada',
    texto: REQUISITO,
    ahoraNo: 'Ahora no',
  },
  enCurso: {
    titulo: 'Jornada en curso',
    texto: (hora: string) => `Desde las ${hora}. Se guarda el recorrido.`,
    cerrar: 'Cerrar jornada',
  },
  sinUbicacion: {
    titulo: 'Jornada sin ubicación',
    texto: 'No diste permiso. Podés vender y cobrar igual.',
    accion: 'Activar ubicación',
    siLaActivas: (horaDeCierre: string) => `Si la activás, mientras ${registro(horaDeCierre)}`,
  },
  fallaGps: {
    titulo: 'No pudimos guardar tu ubicación',
    texto: 'Revisá que la ubicación del teléfono esté prendida. Podés seguir vendiendo y cobrando.',
    accion: 'Revisar ubicación',
  },
  cierre: {
    titulo: '¿Cerrás la jornada?',
    texto: 'Se deja de guardar tu ubicación. Para seguir vendiendo o cobrando vas a tener que iniciar otra.',
    confirmar: 'Cerrar jornada',
    seguir: 'Seguir trabajando',
  },
  resumen: {
    titulo: 'Jornada cerrada',
    inicio: 'Inicio',
    fin: 'Fin',
    duracion: 'Duración',
    ventas: (n: number) => `Ventas (${n})`,
    cobros: (n: number) => `Cobros (${n})`,
    // La maqueta no tiene este estado: sin señal los totales todavía no se conocen.
    sinTotales: 'Los totales de ventas y cobros aparecen cuando vuelva la señal.',
    listo: 'Listo',
  },
  cierreAutomatico: {
    texto: (hora: string) => `Tu jornada se cerró sola a las ${hora}. Acordate de cerrarla al terminar.`,
    entendido: 'Entendido',
  },
  recordatorio: {
    titulo: 'Cerrá tu jornada',
    texto: (horaDeCierre: string) => `Sigue abierta. A las ${horaDeCierre} se cierra sola.`,
  },
} as const
