import { useCallback, useEffect, useRef, useState } from 'react'
import { BackHandler } from 'react-native'
import { router } from 'expo-router'
import { useFocusEffect, usePreventRemove } from 'expo-router/react-navigation'
import { avisar } from '@/core/avisos/avisar'
import { preguntarGuardarAntesDeSalir, registrarPantallaConTrabajo, type AccionesDeBorrador } from '@/core/borradores/salidaConTrabajo'

export const TITULO_SALIR_SIN_GUARDAR = 'Salir sin guardar'
export const MENSAJE_SALIR_SIN_GUARDAR = 'Hay cambios sin guardar. Si salís, se pierden.'

type Opciones = {
  /** Cuándo `valor` ya es el punto de partida (por ejemplo, tras cargar el registro a editar). Por defecto, desde el primer render. */
  listo?: boolean
  /** `false` cuando ya se guardó o no corresponde avisar. Por defecto, activo. */
  activo?: boolean
  /**
   * Operaciones que trabajan con borrador (venta, compra, cobro, pago, transferencia): en vez del aviso de siempre sale
   * «¿Querés guardar antes de salir?» con Guardar, Descartar y Seguir editando, y la pantalla queda anotada para que el
   * menú y la barra de abajo también pregunten antes de cambiar de sección.
   */
  borrador?: AccionesDeBorrador
  /** Con `borrador`: hay datos cargados (no se compara contra el valor inicial: lo restaurado también cuenta). */
  hayDatos?: boolean
  /** Con `borrador`: la ruta de la pantalla, para no preguntar al ir a ella misma. */
  ruta?: string
  /**
   * Con `borrador`: el atrás de Android primero prueba esto (un paso atrás dentro de la pantalla). Si devuelve `true`
   * lo resolvió y no se pregunta; si devuelve `false` el atrás saldría de la pantalla y ahí se pregunta.
   */
  atrasInterno?: () => boolean
  /**
   * El formulario vive en una ventana que la navegación no ve (una `Modal`): su flecha y su atrás llaman a `atras()`,
   * que ahí pregunta «Salir sin guardar». Sin esto, sin `borrador` de preguntar se ocupa la navegación.
   */
  enVentana?: boolean
}

/**
 * Avisa antes de salir de un formulario con cambios sin guardar: flecha de la barra, botón atrás de Android y
 * gesto pasan por el mismo aviso (dentro de una `Modal` hace falta `enVentana` y llamar a `atras()`). Los cambios
 * son lo que difiere de `valor` tal como estaba cuando `listo` se hizo verdadero. Tras guardar, `soltar()` deja navegar sin preguntar.
 */
export function useCambiosSinGuardar(valor: unknown, { listo = true, activo = true, borrador, hayDatos, ruta, atrasInterno, enVentana }: Opciones = {}) {
  const base = useRef<string | null>(null)
  const actual = JSON.stringify(valor)
  if (listo && base.current === null) base.current = actual
  const [suelto, setSuelto] = useState(false)
  const hayCambios = hayDatos !== undefined ? listo && hayDatos : listo && base.current !== null && base.current !== actual
  const prevenir = hayCambios && activo && !suelto

  const acciones = useRef(borrador)
  acciones.current = borrador
  const conBorrador = !!borrador
  const atrasInternoRef = useRef(atrasInterno)
  atrasInternoRef.current = atrasInterno
  const preguntarSinGuardar = (alSalir: () => void) => {
    avisar(TITULO_SALIR_SIN_GUARDAR, MENSAJE_SALIR_SIN_GUARDAR, [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: () => { setSuelto(true); alSalir() } },
    ])
  }
  const desactivar = usePreventRemove(prevenir, ({ repeat }) => {
    if (acciones.current) {
      void preguntarGuardarAntesDeSalir(acciones.current).then((sale) => { if (sale) { setSuelto(true); repeat() } })
      return
    }
    preguntarSinGuardar(repeat)
  })

  // Cambiar de sección desde el menú o la barra no cierra la pantalla: ahí también se pregunta.
  useEffect(() => {
    if (!prevenir || !conBorrador) return undefined
    return registrarPantallaConTrabajo({ ruta, pedirSalida: () => preguntarGuardarAntesDeSalir(acciones.current!).then((sale) => { if (sale) setSuelto(true); return sale }) })
  }, [prevenir, conBorrador, ruta])

  // Con borrador, salir nunca depende de que el navegador dispare `beforeRemove`: si la pantalla es la única de su
  // sección (se abrió desde Inicio), el atrás de Android y la flecha cambian de sección en vez de cerrarla y ese
  // evento no llega. Por eso el atrás de Android y `atras()` preguntan acá, y al elegir Guardar o Descartar se sale.
  const salirPreguntando = (alSalir: () => void) => {
    void preguntarGuardarAntesDeSalir(acciones.current!).then((sale) => { if (sale) { setSuelto(true); desactivar(); alSalir() } })
  }
  const salirRef = useRef(salirPreguntando)
  salirRef.current = salirPreguntando
  // El atrás de Android y la flecha se comportan igual aunque no haya datos: un paso atrás interno se atiende siempre.
  const prevenirRef = useRef(prevenir)
  prevenirRef.current = prevenir
  const conBorradorRef = useRef(conBorrador)
  conBorradorRef.current = conBorrador
  const conAtrasInterno = !!atrasInterno
  const escuchaAtras = (prevenir && conBorrador) || (conAtrasInterno && activo && !suelto)
  useFocusEffect(useCallback(() => {
    if (!escuchaAtras) return undefined
    const oyente = BackHandler.addEventListener('hardwareBackPress', () => {
      if (atrasInternoRef.current?.()) return true
      if (prevenirRef.current && conBorradorRef.current) {
        salirRef.current(() => router.back())
        return true
      }
      return false
    })
    return () => oyente.remove()
  }, [escuchaAtras]))

  // La pantalla vive en el cajón y no se desmonta al cambiar de sección (Guardar, menú): al volver a abrirla sin tocar
  // nada, el «suelto» de la salida anterior no vale y salir vuelve a preguntar.
  useFocusEffect(useCallback(() => { setSuelto(false) }, []))

  // Un cambio nuevo después de soltar (formulario que sigue abierto) vuelve a avisar.
  useEffect(() => { if (suelto) setSuelto(false) }, [actual]) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    hayCambios,
    soltar: () => { setSuelto(true); desactivar() },
    /**
     * La flecha de la barra: con datos y `borrador` o `enVentana` pregunta y después ejecuta `alSalir`; en los demás
     * casos, `alSalir` directo.
     */
    atras: (alSalir: () => void) => {
      if (prevenir && conBorrador) salirRef.current(alSalir)
      else if (prevenir && enVentana) preguntarSinGuardar(() => { desactivar(); alSalir() })
      else alSalir()
    },
  }
}
