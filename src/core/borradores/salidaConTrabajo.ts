import { Alert } from 'react-native'

export const TITULO_GUARDAR_ANTES_DE_SALIR = '¿Querés guardar antes de salir?'
export const MENSAJE_GUARDAR_ANTES_DE_SALIR = 'Guardamos lo que cargaste como borrador y lo retomás cuando vuelvas.'

/** Qué se está por guardar, para mostrarlo en el aviso de salida (la línea que falta no se muestra). */
export interface ResumenDeBorrador {
  /** Qué operación es, p. ej. "Venta · Pedido". */
  etiqueta: string
  /** La línea principal: el cliente (por su dirección), el proveedor o las cuentas. */
  principal?: string
  /** Texto secundario a la izquierda del monto, p. ej. "3 productos". */
  detalle?: string
  monto?: number
  /** Desde dónde se retoma, p. ej. "Compras" (va en «lo retomás desde …»). */
  retomaEn: string
}

/** Lo que una pantalla con trabajo a medias sabe hacer con su borrador. */
export interface AccionesDeBorrador {
  /** Deja el borrador guardado. Si falla, la pantalla se queda (no se pierde lo cargado). */
  guardar: () => Promise<void> | void
  /** Borra el borrador. */
  descartar: () => Promise<void> | void
  /** Qué se está por guardar; se lee al abrirse el aviso. Sin esto el aviso no muestra tarjeta de resumen. */
  resumen?: () => ResumenDeBorrador | undefined
  /**
   * Se llama antes de mostrar el aviso: si lo que hay no vale la pena guardarlo (una venta sin productos), la pantalla
   * suelta su borrador y devuelve `true`, y se sale sin preguntar. Sin esto, o con `false`, se pregunta como siempre.
   */
  salirSinPreguntar?: () => boolean
}

export const ERROR_AL_GUARDAR_BORRADOR = 'No pudimos guardar el borrador. Revisá la conexión y probá de nuevo.'
export const ERROR_AL_DESCARTAR_BORRADOR = 'No pudimos descartar el borrador. Probá de nuevo.'

/** Un pedido de aviso que el anfitrión (`AvisoGuardarAntesDeSalirHost`) dibuja como hoja inferior. */
export interface PedidoDeAviso {
  acciones: AccionesDeBorrador
  resolver: (sale: boolean) => void
}
type Anfitrion = (pedido: PedidoDeAviso) => void
let anfitrion: Anfitrion | null = null

/** El anfitrión se anota al montarse; devuelve cómo borrarse. Sin anfitrión (tests, antes de montar) se usa el Alert nativo. */
export function registrarAnfitrionDeAviso(a: Anfitrion): () => void {
  anfitrion = a
  return () => { if (anfitrion === a) anfitrion = null }
}

/**
 * El aviso obligatorio al salir de una operación con datos cargados: Guardar (queda el borrador y se sale), Descartar
 * (se borra y se sale) o Seguir editando. Resuelve `true` si hay que salir. Un solo aviso para el atrás, el gesto, el
 * atrás de Android y el cambio de sección desde el menú o la barra. Lo dibuja el anfitrión montado en `app/_layout.tsx`;
 * si no hay ninguno montado (tests, o antes de montar) cae al Alert nativo de siempre.
 */
export function preguntarGuardarAntesDeSalir(acciones: AccionesDeBorrador): Promise<boolean> {
  if (acciones.salirSinPreguntar?.()) return Promise.resolve(true)
  return new Promise((resolver) => {
    if (anfitrion) { anfitrion({ acciones, resolver }); return }
    const salirTras = (hacer: () => Promise<void> | void, falla: string) => async () => {
      try {
        await hacer()
        resolver(true)
      } catch {
        Alert.alert('No se pudo', falla)
        resolver(false)
      }
    }
    Alert.alert(
      TITULO_GUARDAR_ANTES_DE_SALIR,
      MENSAJE_GUARDAR_ANTES_DE_SALIR,
      [
        { text: 'Seguir editando', style: 'cancel', onPress: () => resolver(false) },
        { text: 'Descartar', style: 'destructive', onPress: salirTras(acciones.descartar, ERROR_AL_DESCARTAR_BORRADOR) },
        { text: 'Guardar', onPress: salirTras(acciones.guardar, ERROR_AL_GUARDAR_BORRADOR) },
      ],
      { cancelable: true, onDismiss: () => resolver(false) },
    )
  })
}

interface Pantalla { id: symbol; ruta?: string; pedirSalida: () => Promise<boolean> }
const abiertas: Pantalla[] = []

/**
 * La pantalla que tiene trabajo sin guardar se anota acá para que el menú lateral, la barra de abajo y los accesos de
 * Inicio le pregunten antes de cambiar de sección (esas rutas no cierran la pantalla: queda montada en su sección y,
 * si no se pregunta, el trabajo se abandona sin aviso). Devuelve cómo borrarse.
 */
export function registrarPantallaConTrabajo(p: { ruta?: string; pedirSalida: () => Promise<boolean> }): () => void {
  const entrada: Pantalla = { id: Symbol('pantalla-con-trabajo'), ...p }
  abiertas.push(entrada)
  return () => {
    const i = abiertas.indexOf(entrada)
    if (i >= 0) abiertas.splice(i, 1)
  }
}

export const hayTrabajoAbierto = () => abiertas.length > 0

/** Una pantalla con trabajo ya anotada con esa ruta: no hace falta preguntar al volver a ella. */
const esLaMisma = (p: Pantalla, destino: string) => !!p.ruta && destino.split('?')[0] === p.ruta

/**
 * Para los accesos que cambian de sección: `true` si se puede ir (nada que guardar, o la persona eligió Guardar o
 * Descartar), `false` si eligió Seguir editando.
 */
export async function puedeIrA(destino: string): Promise<boolean> {
  for (const p of [...abiertas]) {
    if (esLaMisma(p, destino)) continue
    if (!(await p.pedirSalida())) return false
  }
  return true
}
