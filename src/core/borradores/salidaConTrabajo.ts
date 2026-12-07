import { Alert } from 'react-native'

export const TITULO_GUARDAR_ANTES_DE_SALIR = '¿Querés guardar antes de salir?'
export const MENSAJE_GUARDAR_ANTES_DE_SALIR = 'Guardamos lo que cargaste como borrador y lo retomás cuando vuelvas.'

/** Lo que una pantalla con trabajo a medias sabe hacer con su borrador. */
export interface AccionesDeBorrador {
  /** Deja el borrador guardado. Si falla, la pantalla se queda (no se pierde lo cargado). */
  guardar: () => Promise<void> | void
  /** Borra el borrador. */
  descartar: () => Promise<void> | void
}

/**
 * El aviso obligatorio al salir de una operación con datos cargados: Guardar (queda el borrador y se sale), Descartar
 * (se borra y se sale) o Seguir editando. Resuelve `true` si hay que salir. Un solo aviso para el atrás, el gesto, el
 * atrás de Android y el cambio de sección desde el menú o la barra.
 */
export function preguntarGuardarAntesDeSalir(acciones: AccionesDeBorrador): Promise<boolean> {
  return new Promise((resolver) => {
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
        { text: 'Descartar', style: 'destructive', onPress: salirTras(acciones.descartar, 'No pudimos descartar el borrador. Probá de nuevo.') },
        { text: 'Guardar', onPress: salirTras(acciones.guardar, 'No pudimos guardar el borrador. Revisá la conexión y probá de nuevo.') },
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
