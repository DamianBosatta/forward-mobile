import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '@/core/api/client'
import { esError } from '@/core/api/errores'
import { depositosKeys } from '@/libs/api-client/depositos'
import { useCajaActiva } from '@/libs/api-client/finanzas'
import { useDepositoParaRegistrar } from '@/features/deposito-sesion/hooks/useDepositoDeSesion'
import type {
  CuentaCorrienteResumenDto, GetMovimientosCuentaDto, ImputacionMovimientoDto, MovimientoSocioDtoPaginatedResponse, SocioDetailDto, TipoCuentaSocio,
} from '@/libs/api-client/types'
import type { components } from '@/libs/api-client/generated/schema'
import { cuentasKeys } from '@/libs/api-client/cuentas'
import type { CobroPayload } from '../lib/cobro'
import { invalidarPorMovimientoDeDinero } from '@/libs/api-client/invalidaciones'

export type MedioDePago = components['schemas']['MedioPagoResponse']

/** Medios de pago activos para un cobro (`GET /gastos/medios-pago`, pide MOD_PAGOS:Read). */
export function useMediosDeCobro() {
  return useQuery({
    queryKey: ['medios-pago', 'activos'],
    queryFn: () => api.get<MedioDePago[]>('/api/v1/gastos/medios-pago'),
    staleTime: 10 * 60_000,
  })
}

/**
 * La caja donde entra el efectivo del cobro: la del depósito de la sesión (`useDepositoParaRegistrar`: el elegido en
 * Inicio; con "Todos", el Central; sin permiso de ver todos, el propio), como `useCajaActivaDeTrabajo` de la web. No
 * se elige entre las cajas abiertas: se cambia el depósito de la sesión. `data` es `null` si ese depósito no tiene la
 * caja abierta. `nombre`: el de la caja abierta o, si no hay, el del depósito si la lista ya está en caché.
 */
export function useCajaDelCobro(enabled: boolean) {
  const depositoId = useDepositoParaRegistrar()
  const caja = useCajaActiva(depositoId, { enabled })
  const qc = useQueryClient()
  const nombre = caja.data?.abierta && caja.data.depositoNombre
    ? caja.data.depositoNombre
    : qc.getQueryData<{ id?: string; nombre?: string | null }[]>(depositosKeys.lists())?.find(d => d.id === depositoId)?.nombre ?? null
  return { depositoId, nombre, caja }
}

export type CajaDelCobro = ReturnType<typeof useCajaDelCobro>

/**
 * Una cuenta propia como opción del selector, sin saldo (`CuentaPropiaOpcionDto`). `saldoActual` solo
 * viene con un servidor anterior, que contesta con la lista completa de `GET /cuentas-corrientes/propias`.
 */
export type CuentaParaCobrar = Pick<CuentaCorrienteResumenDto, 'id' | 'nombre' | 'esCuentaCajaEfectivo' | 'esCuentaCarteraCheques'>
  & Partial<Pick<CuentaCorrienteResumenDto, 'saldoActual'>>

const URL_PARA_COBRAR = '/api/v1/cuentas-corrientes/propias/para-cobrar'
const sinCajaNiCartera = (cuentas: CuentaParaCobrar[]) => cuentas.filter(c => !c.esCuentaCajaEfectivo && !c.esCuentaCarteraCheques)

/**
 * Las cuentas propias que el usuario puede operar: `GET /cuentas-corrientes/propias/para-cobrar` (MOD_PAGOS:Create), sin
 * saldos y solo las activas. El servidor la recorta por usuario: quien está limitado a su depósito (sin
 * CAP_VER_TODOS_LOS_DEPOSITOS) recibe solo el efectivo de su depósito, porque cobrar o pagar contra un banco, una
 * tarjeta o la cartera de cheques le da 403 (auditoría 11). Es la lista completa, con la caja de efectivo y la cartera:
 * de ella sale qué medios se ofrecen (`useMediosOperables`) y adónde puede entrar una transferencia (`useCuentasDeDestino`).
 * Un 404 (servidor anterior) no tiene respaldo: no hay lista y decide el servidor. Antes caía en
 * `GET /cuentas-corrientes/propias`, que devuelve todas las cuentas y ya no se usa para cobrar.
 */
export function useCuentasOperables(enabled: boolean) {
  return useQuery({
    queryKey: [...cuentasKeys.all, 'propias', 'operables'],
    enabled,
    queryFn: async (): Promise<CuentaParaCobrar[]> => {
      const lista = await api.get<CuentaParaCobrar[]>(URL_PARA_COBRAR, { estadosEsperados: [404] })
      return Array.isArray(lista) ? lista : [] // un 404 o una respuesta rara: sin lista, decide el servidor
    },
    staleTime: 10 * 60_000,
  })
}

/** Las cuentas operables donde puede entrar una transferencia o un depósito: ni la caja de efectivo ni la cartera de cheques, que tienen su propio camino. */
export function useCuentasDeDestino(enabled: boolean) {
  const cuentas = useCuentasOperables(enabled)
  return { ...cuentas, data: cuentas.data ? sinCajaNiCartera(cuentas.data) : undefined }
}

/**
 * Cuentas propias con respaldo, para la transferencia entre cuentas (no es un cobro ni un pago): `GET
 * /cuentas-corrientes/propias/para-cobrar` y, con un servidor anterior (404) y `conCuentasCorrientes` (MOD_CC:Read),
 * `GET /cuentas-corrientes/propias`. Los cobros y los pagos no la usan: ver `useCuentasDeDestino`.
 */
export function useCuentasPropias(enabled: boolean, conCuentasCorrientes: boolean) {
  return useQuery({
    queryKey: [...cuentasKeys.all, 'propias', 'para-cobrar', conCuentasCorrientes],
    enabled,
    queryFn: async (): Promise<CuentaParaCobrar[]> => {
      try {
        return await api.get<CuentaParaCobrar[]>(URL_PARA_COBRAR, { estadosEsperados: [404] })
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404) || !conCuentasCorrientes) throw e
        const todas = await api.get<CuentaCorrienteResumenDto[]>('/api/v1/cuentas-corrientes/propias')
        return todas.filter(c => c.activo)
      }
    },
    select: sinCajaNiCartera,
    staleTime: 10 * 60_000,
  })
}

export type DocumentoPendiente = components['schemas']['DocumentoPendienteDto']

/** Ventas y facturas con saldo del cliente, para la imputación manual (`GET /deudas/socios/{id}/pendientes`, MOD_PAGOS:Read). */
export function useDocumentosPendientes(socioId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...cuentasKeys.all, 'pendientes', socioId],
    enabled,
    queryFn: () => api.get<DocumentoPendiente[]>(`/api/v1/deudas/socios/${socioId}/pendientes?incluirFacturas=true`),
  })
}

type PagoRegistrado = components['schemas']['PagoRegistradoResponse']

/** Cobro registrado: el id del pago y la cuenta donde quedó, si el servidor la informa. */
export interface CobroRegistrado {
  /** `null` si un 2xx no trajo el id: el cobro se da por hecho, pero no se puede buscar su cuenta. */
  pagoId: string | null
  /** `null` si la respuesta no la trae (un 409 por la clave o un servidor anterior a forward-system #868): se busca en los movimientos. Este camino sigue siendo necesario: el sobre del 409 nunca trae la cuenta (REQ-02). */
  tipoCuenta: TipoCuentaSocio | null
  /** El servidor ya tenía este cobro con esta clave y el mismo cuerpo (un reintento): devolvió el que había, no cargó otro. */
  yaEstaba?: boolean
  /**
   * La clave ya había registrado OTRO cobro (409 `ClaveIdempotenciaConOtroCuerpo`): lo de ahora no se cargó,
   * `pagoId` es el que quedó grabado. Pasa si se cambió el formulario después de un intento sin respuesta.
   */
  conLoDeAntes?: boolean
  /** El cobro se registró con esta clave y después se anuló (409 `ClaveIdempotenciaDePagoAnulado`): no se cargó uno nuevo. */
  anulado?: boolean
  /** Lo que dijo el servidor, para mostrarlo tal cual cuando no hay un texto propio (cobro anulado). */
  aviso?: string
}

const esTipoCuenta = (t: unknown): t is TipoCuentaSocio => t === 'Tst' || t === 'Normal'

const GUID_VACIO = '00000000-0000-0000-0000-000000000000'

/** El id del pago que trae el 409 de la clave (forward-system #906, #1002); null si no trae ninguno (Guid vacío). */
const pagoDelConflicto = (data: unknown): string | null =>
  typeof data === 'string' && data && data !== GUID_VACIO ? data : null

/**
 * La clave pertenece a un pago de OTRO socio: 409 `ClaveIdempotenciaConOtroCuerpo` con el Guid vacío (el servidor
 * no devuelve ningún dato del pago). Esa clave ya no sirve para este cobro, la pantalla tiene que usar otra.
 */
export const claveDeOtroSocio = (e: unknown): boolean =>
  esError(e, 'ClaveIdempotenciaConOtroCuerpo') && e.status === 409 && pagoDelConflicto(e.data) === null

/**
 * Registra el cobro. Devuelve el id del pago y, desde forward-system #868, la cuenta que eligió el
 * servidor (`tipoCuenta`, en el sobre al lado de `data`). El cuerpo lleva una clave de idempotencia por
 * cobro (`CobroPayload.claveIdempotencia`): tocar de nuevo tras un corte la reusa y el servidor devuelve
 * el pago que ya tenía en vez de cargar otro. Sin reintentos automáticos: un servidor anterior ignora la
 * clave y repetir el pedido podría cargar el cobro dos veces.
 */
export function useRegistrarCobro() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: CobroPayload): Promise<CobroRegistrado> => {
      try {
        const r = await api.postConSobre<string | undefined, PagoRegistrado>('/api/v1/Finanzas/pagos/multilinea', payload)
        const tipo = r.sobre?.tipoCuenta
        // Un reintento idéntico lo marca el servidor con `repetida` (forward-system #1002), no con el texto del mensaje.
        return { pagoId: r.data ?? null, tipoCuenta: esTipoCuenta(tipo) ? tipo : null, yaEstaba: r.sobre?.repetida === true }
      } catch (e) {
        // Se decide por el código del 409, nunca por el texto. Su sobre de error no trae la cuenta: se busca como con un
        // servidor viejo. La clave de otro socio (sin pago) es un error común: se muestra el motivo del servidor.
        if (esError(e, 'ClaveIdempotenciaDePagoAnulado')) {
          const anulado = pagoDelConflicto(e.data)
          if (anulado) return { pagoId: anulado, tipoCuenta: null, anulado: true, aviso: e.message || undefined }
        }
        if (esError(e, 'ClaveIdempotenciaConOtroCuerpo')) {
          const grabado = pagoDelConflicto(e.data)
          if (grabado) return { pagoId: grabado, tipoCuenta: null, conLoDeAntes: true }
        }
        throw e
      }
    },
    retry: false,
    onSuccess: () => invalidarPorMovimientoDeDinero(qc),
  })
}

/**
 * En qué cuenta del cliente quedó el cobro, según el servidor. Si el alta la informó, es esa. Si no
 * (servidor viejo), la cuenta cuyo movimiento lleva ese `pagoId`, en la primera página de cada una.
 */
export function useCuentaDelPago(cobro: CobroRegistrado, cuentas: { cuentaId?: string | null; cuentaNormalId?: string | null }) {
  const { pagoId, tipoCuenta } = cobro
  const buscada = useQuery({
    queryKey: [...cuentasKeys.all, 'cuenta-del-pago', pagoId],
    enabled: !tipoCuenta && !!pagoId,
    queryFn: async (): Promise<TipoCuentaSocio | null> => {
      const candidatas: [TipoCuentaSocio, string | null | undefined][] = [['Tst', cuentas.cuentaId], ['Normal', cuentas.cuentaNormalId]]
      for (const [tipo, id] of candidatas) {
        if (!id) continue
        const r = await api.get<GetMovimientosCuentaDto>(`/api/v1/cuentas-corrientes/${id}/movimientos?pageNumber=1&pageSize=20`)
        if (r.movimientos.items?.some(m => m.pagoId === pagoId)) return tipo
      }
      return null
    },
  })
  return { cuenta: tipoCuenta ?? buscada.data ?? null, buscando: !tipoCuenta && buscada.isLoading }
}

/** Lo que `GET /Pagos/{id}` dice de un cobro. `imputaciones` es opcional: un servidor anterior a #905 no la manda. */
type PagoConImputaciones = Omit<components['schemas']['PagoDto'], 'imputaciones'> & {
  imputaciones?: components['schemas']['ImputacionDelPagoDto'][]
}

/**
 * A qué comprobantes se aplicó el cobro, según el servidor: las `imputaciones` de `GET /Pagos/{id}`.
 * Con un servidor que no las manda (o sin MOD_PAGOS:Read), se cruza el movimiento del pago en su cuenta
 * (que trae `pagoId`) con el mismo asiento de los movimientos del cliente (que trae `imputadoA`).
 * Null si no se puede saber (servidor anterior a #905, sin acceso o el asiento no está en la primera página).
 */
export function useImputadoDelPago(
  pagoId: string | null,
  cuenta: TipoCuentaSocio | null,
  cliente: Pick<SocioDetailDto, 'id' | 'cuentaId' | 'cuentaNormalId' | 'puedeVerCuentaCorriente'>,
) {
  const cuentaId = cuenta === 'Tst' ? cliente.cuentaId : cuenta === 'Normal' ? cliente.cuentaNormalId : null
  return useQuery({
    queryKey: [...cuentasKeys.all, 'imputado-del-pago', pagoId, cuenta],
    enabled: !!pagoId,
    retry: false,
    queryFn: async (): Promise<ImputacionMovimientoDto[] | null> => {
      // Quien cobra puede no tener MOD_PAGOS:Read: ese 403 es esperado y no va a Sentry.
      const pago = await api.get<PagoConImputaciones>(`/api/v1/Pagos/${pagoId}`, { estadosEsperados: [403] }).catch(() => null)
      if (pago?.imputaciones) return pago.imputaciones.map(i => ({ comprobante: i.codigoVenta, monto: i.montoAmount }))
      if (!cuentaId || !cliente.puedeVerCuentaCorriente) return null
      const deLaCuenta = await api.get<GetMovimientosCuentaDto>(`/api/v1/cuentas-corrientes/${cuentaId}/movimientos?pageNumber=1&pageSize=20`)
      const asiento = deLaCuenta.movimientos.items?.find(m => m.pagoId === pagoId)
      if (!asiento) return null
      const delCliente = await api.get<MovimientoSocioDtoPaginatedResponse>(
        `/api/v1/cuentas-corrientes/socios/${cliente.id}/movimientos?pageNumber=1&pageSize=20&cuenta=${cuenta}`,
        { estadosEsperados: [404] },
      )
      return delCliente.items?.find(m => m.id === asiento.id)?.imputadoA ?? null
    },
  })
}
