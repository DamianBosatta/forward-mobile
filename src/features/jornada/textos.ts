/**
 * Todos los textos de la jornada del vendedor (maqueta aprobada `maquetas-jornada-vendedores`, secciones 1 a 4).
 *
 * De la ubicación se dice un solo hecho: que se guarda durante la jornada. La maqueta agregaba "cada 5 minutos"; no va,
 * porque el intervalo puede ser otro mientras la jornada está en curso y el texto sería falso.
 */
export const TEXTOS = {
  inicio: {
    explicacion: (horaDeCierre: string) => `Mientras la jornada esté abierta se guarda tu ubicación, hasta que la cierres o hasta las ${horaDeCierre}.`,
    condicion: 'Para vender y cobrar tenés que iniciar la jornada. La ubicación no es obligatoria: si no la activás, trabajás igual.',
    iniciar: 'Iniciar jornada',
    soloConsultar: 'Ahora no, solo consultar',
  },
  exigida: {
    titulo: 'Iniciá la jornada',
    texto: 'Para vender y cobrar tenés que iniciar la jornada.',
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
  avisoGps: { notificationTitle: 'Recorrido en curso', notificationBody: 'Se guarda tu recorrido.' },
  recordatorio: {
    titulo: 'Cerrá tu jornada',
    texto: (horaDeCierre: string) => `Sigue abierta. A las ${horaDeCierre} se cierra sola.`,
  },
} as const
