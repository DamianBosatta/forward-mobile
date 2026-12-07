import { hayTrabajoAbierto, puedeIrA } from './salidaConTrabajo'

/** Las operaciones con borrador: entrar de nuevo vuelve a la misma pantalla en vez de apilar otra copia. */
const RUTAS_DE_OPERACION = [
  '/(tabs)/ventas/nueva',
  '/(tabs)/compras/nueva',
  '/(tabs)/cuentas/cobro',
  '/(tabs)/tesoreria/pagos/pagar',
  '/(tabs)/tesoreria/transferencia',
]

export const esRutaDeOperacion = (href: string) => RUTAS_DE_OPERACION.includes(href.split('?')[0])

interface Enrutador { push: (href: never, opciones?: { dangerouslySingular?: boolean }) => void }

/**
 * Cambiar de sección desde el menú lateral, la barra de abajo o los accesos de Inicio: si hay una operación a medias
 * pregunta primero «¿Querés guardar antes de salir?» (esas rutas no cierran la pantalla). Las operaciones con borrador
 * se abren como pantalla singular.
 */
export function irASeccion(router: Enrutador, href: string): void | Promise<void> {
  const ir = () => (esRutaDeOperacion(href) ? router.push(href as never, { dangerouslySingular: true }) : router.push(href as never))
  // Sin nada a medias se navega en el acto (como antes); con algo a medias, después de la respuesta.
  if (!hayTrabajoAbierto()) return ir()
  return puedeIrA(href).then((puede) => { if (puede) ir() })
}
