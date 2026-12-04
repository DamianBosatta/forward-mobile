/**
 * ARQ-04 (decisión #32 del dueño): la app usa la MISMA tabla de rutas que la web. Que la copia sea la de la web
 * (texto por texto) lo comprueban `check:reglas` y `copiasDeReglas.test.ts`; acá, cómo se decide con ella.
 */
import { permisosDesde } from '@/features/auth/lib/permisos'
import { REGLAS_DE_RUTA, cumple, puedeAbrir, reglaDeRuta } from '../reglasDeRuta'

const filas = (...grants: string[]) =>
  permisosDesde(grants.map((g) => {
    const [module, acciones = 'R'] = g.split(':')
    return { module, canRead: acciones.includes('R'), canCreate: acciones.includes('C'), canUpdate: acciones.includes('U'), canDelete: acciones.includes('D') }
  }) as never)

describe('se decide igual que en la web', () => {
  it('gana la primera regla que coincide y una ruta sin regla queda abierta', () => {
    expect(reglaDeRuta('/ventas/v9/editar')?.requiere).toEqual({ modulo: 'MOD_VENTAS', accion: 'update' })
    expect(reglaDeRuta('/ventas/nueva')?.requiere).toEqual({ modulo: 'MOD_VENTAS', accion: 'create' })
    expect(reglaDeRuta('/calendario')).toBeUndefined()
    expect(puedeAbrir(filas(), '/calendario')).toBe(true)
  })

  it('`ademas` exige también la capacidad: Pagos sin CAP_VER_TESORERIA no abre', () => {
    expect(puedeAbrir(filas('MOD_PAGOS'), '/finanzas/pagos')).toBe(false)
    expect(puedeAbrir(filas('MOD_PAGOS', 'CAP_VER_TESORERIA'), '/finanzas/pagos')).toBe(true)
  })

  it('un módulo en lista alcanza con cualquiera (OR) y respeta la acción', () => {
    expect(puedeAbrir(filas('MOD_PROVEEDORES'), '/socios/s1')).toBe(true)
    expect(puedeAbrir(filas('MOD_CLIENTES'), '/socios/nueva')).toBe(false)
    expect(puedeAbrir(filas('MOD_CLIENTES:RC'), '/socios/nueva')).toBe(true)
  })

  it('el query param cambia la regla: /compras/nueva?edit= pide Update', () => {
    expect(puedeAbrir(filas('MOD_COMPRAS:RC'), '/compras/nueva')).toBe(true)
    expect(puedeAbrir(filas('MOD_COMPRAS:RC'), '/compras/nueva?edit=1')).toBe(false)
    expect(cumple(filas('MOD_COMPRAS:RU'), REGLAS_DE_RUTA.find((r) => r.searchParam === 'edit')!.requiere)).toBe(true)
  })
})
