import { useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { usePreventRemove } from 'expo-router/react-navigation'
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
}

/**
 * Avisa antes de salir de un formulario con cambios sin guardar: flecha de la barra, botón atrás de Android y
 * gesto pasan por el mismo aviso. Los cambios son lo que difiere de `valor` tal como estaba cuando `listo`
 * se hizo verdadero. Tras guardar, `soltar()` deja navegar sin preguntar.
 */
export function useCambiosSinGuardar(valor: unknown, { listo = true, activo = true, borrador, hayDatos, ruta }: Opciones = {}) {
  const base = useRef<string | null>(null)
  const actual = JSON.stringify(valor)
  if (listo && base.current === null) base.current = actual
  const [suelto, setSuelto] = useState(false)
  const hayCambios = hayDatos !== undefined ? listo && hayDatos : listo && base.current !== null && base.current !== actual
  const prevenir = hayCambios && activo && !suelto

  const acciones = useRef(borrador)
  acciones.current = borrador
  const conBorrador = !!borrador
  const desactivar = usePreventRemove(prevenir, ({ repeat }) => {
    if (acciones.current) {
      void preguntarGuardarAntesDeSalir(acciones.current).then((sale) => { if (sale) { setSuelto(true); repeat() } })
      return
    }
    Alert.alert(TITULO_SALIR_SIN_GUARDAR, MENSAJE_SALIR_SIN_GUARDAR, [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: () => { setSuelto(true); repeat() } },
    ])
  })

  // Cambiar de sección desde el menú o la barra no cierra la pantalla: ahí también se pregunta.
  useEffect(() => {
    if (!prevenir || !conBorrador) return undefined
    return registrarPantallaConTrabajo({ ruta, pedirSalida: () => preguntarGuardarAntesDeSalir(acciones.current!).then((sale) => { if (sale) setSuelto(true); return sale }) })
  }, [prevenir, conBorrador, ruta])

  // Un cambio nuevo después de soltar (formulario que sigue abierto) vuelve a avisar.
  useEffect(() => { if (suelto) setSuelto(false) }, [actual]) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    hayCambios,
    soltar: () => { setSuelto(true); desactivar() },
  }
}
