import { useCallback, useEffect, useRef, useState } from 'react'
import { useDepositoDeVenta } from './useDepositoDeVenta'
import { useQueryClient } from '@tanstack/react-query'
import { guardarBorradorVenta, servidorGuardaElTipo, useDescartarBorradorVenta, useIniciarBorradorVenta, ventasKeys } from '@/libs/api-client/ventas'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useAutoguardado } from './useAutoguardado'
import type { VentaCargada } from '../lib/hidratar'
import type { LineaCarrito } from '../lib/carrito'
import type { CatalogoStockItem } from '@/libs/api-client'
import { aAutoguardado, hastaElTope, superaElTope, type AutoguardadoVenta } from '../lib/payload'
import { marcarVieja } from '@/libs/api-client/invalidaciones'
import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { colaReservaBorrador, leerCola } from '@/features/venta-sin-senal/lib/cola'
import { descartarConReintento } from '../lib/descartarConReintento'
import { descartarSiNoCambio, releerBorrador } from '../lib/descartarSiNoCambio'
import { anotarCreacion, borradorEnUso, hayCreacionVigente, seUsoElBorrador, usarBorrador } from '../lib/ventaEnCurso'

type TipoOperacion = 'Pedido' | 'Presupuesto'

/** El carrito de una venta cuyo borrador todavía no existe en el servidor (MR-02). */
export interface CarritoSinBorrador {
  clienteId: string
  tipoOperacion: TipoOperacion
  depositoId: string
  valores: AutoguardadoVenta
  /**
   * La fila del catálogo de cada línea al guardarse: con el catálogo truncado, lo que no se llegó a bajar vuelve con
   * ella en vez de sacarse. Opcional: lo guardado antes de este campo no la tiene.
   */
  productos?: CatalogoStockItem[]
  /** Cuándo se guardó, en ms. */
  en: number
}

/** La clave del usuario de AHORA (se lee en cada llamada: el módulo carga antes del login). Sin sesión, no se guarda. */
const claveCarritoSinBorrador = (): string | null => {
  const usuarioId = useAuthStore.getState().user?.id
  return usuarioId ? `venta-nueva:carrito-sin-borrador:${usuarioId}` : null
}

const esCarritoSinBorrador = (v: unknown): v is CarritoSinBorrador => {
  const c = v as Partial<CarritoSinBorrador> | null
  return typeof c?.clienteId === 'string' && !!c.clienteId
    && (c.tipoOperacion === 'Pedido' || c.tipoOperacion === 'Presupuesto')
    && typeof c.depositoId === 'string' && typeof c.en === 'number'
    && typeof c.valores === 'object' && c.valores !== null && Array.isArray(c.valores.items)
}

/** Las filas guardadas que sirven (con `id`); lo ilegible cuenta como que no hay. */
const productosGuardados = (g: CarritoSinBorrador): CatalogoStockItem[] =>
  Array.isArray(g.productos) ? g.productos.filter((p) => typeof p?.id === 'string') : []

/** El carrito sin borrador del usuario; lo ilegible no se usa. */
export function leerCarritoSinBorrador(): CarritoSinBorrador | null {
  const clave = claveCarritoSinBorrador()
  if (!clave) return null
  try {
    const v: unknown = JSON.parse(storage.getString(clave) ?? 'null')
    return esCarritoSinBorrador(v) ? v : null
  } catch {
    return null
  }
}

export function borrarCarritoSinBorrador(): void {
  const clave = claveCarritoSinBorrador()
  if (clave) storage.remove(clave)
}

/**
 * Lo guardado vuelve a la pantalla (MR-02). Cada línea toma la fila del catálogo de HOY (precio, piso, stock), como al
 * retomar un borrador. Lo que no está en el catálogo:
 * - completo: ya no se vende; se saca y se cuenta en `faltan` para avisarlo;
 * - truncado (`truncado`): puede no haberse bajado; vuelve con la fila guardada (precio y stock de cuando se armó) y no
 *   se avisa. Sin fila guardada (lo guardado antes de `productos`) no se puede mostrar: se saca sin contarlo en `faltan`.
 * La cabecera es la del autoguardado (sin el tilde de factura, que no viaja en él).
 */
export function restaurarCarritoSinBorrador(g: CarritoSinBorrador, catalogo: CatalogoStockItem[], truncado = false) {
  const v = g.valores
  const guardados = truncado ? productosGuardados(g) : []
  let faltan = 0
  const lineas: LineaCarrito[] = v.items.flatMap((it) => {
    const producto = catalogo.find((p) => p.id === it.productoId) ?? guardados.find((p) => p.id === it.productoId)
    if (!producto && !truncado) faltan++
    return producto ? [{ productoId: it.productoId, producto, cantidad: it.cantidad, descuentoPct: it.descuentoPorcentaje }] : []
  })
  const cabecera: VentaCargada['cabecera'] = {
    metodoEntrega: v.metodoEntrega, fecha: v.fechaEntrega ?? null, flete: v.cargoFlete ?? 0,
    observaciones: v.observaciones ?? '', conFactura: false, condicionPago: v.condicionPago,
    ...(v.direccionEntregaId ? { direccionEntregaId: v.direccionEntregaId } : {}),
  }
  return { lineas, faltan, descuentoGeneral: v.descuentoGeneral, cabecera }
}

/** La fila de cada producto del carrito, una por producto. */
const productosDe = (lineas: LineaCarrito[]): CatalogoStockItem[] =>
  [...new Map(lineas.map((l) => [l.productoId, l.producto])).values()]

function guardarCarritoSinBorrador(c: CarritoSinBorrador): void {
  const clave = claveCarritoSinBorrador()
  if (!clave) return
  if (c.valores.items.length === 0) storage.remove(clave)
  else storage.set(clave, JSON.stringify(c))
}

/**
 * Borrador de la venta nueva (mismo flujo que la web): nace en el servidor al elegir el cliente y
 * desde ahí se autoguarda. Si no se puede crear, la venta se sigue armando sin autoguardado.
 *
 * `topePedido`: el tope de descuento del vendedor cuando se arma un Pedido (0 o ausente: no aplica). Un
 * servidor que guarda el tipo del borrador (forward-system #883) acepta en el autoguardado de un Pedido
 * un descuento sobre el tope; uno viejo crea todo borrador como Presupuesto y lo rechaza, así que ahí el
 * autoguardado manda cada descuento hasta el tope (`retenido`) y el elegido viaja en el POST /Ventas final.
 *
 * MR-02: desde `crear` hasta que el borrador existe (sin señal el POST queda en pausa; si falla, se arma sin
 * autoguardado), el carrito se guarda en el MMKV del teléfono por usuario (`leerCarritoSinBorrador`): si el sistema
 * mata la app en ese rato, lo tipeado no se pierde. Al crearse el borrador, al retomar otro, al descartar o con el
 * carrito vacío, se borra; también al terminar la venta (`cerrar`: grabada o en la cola sin señal). Editar o retomar una
 * venta nunca lo guarda (ya existe en el servidor). La pantalla lo restaura al abrir una venta nueva (`VentaNuevaPantalla`).
 * Una venta que terminó (grabada, en la cola, descartada o cerrada) antes de que naciera su borrador no lo adopta: el que
 * llega tarde se descarta solo, para que no quede en Borradores en 0 (`descartarElQueLlegoTarde`).
 * `lineas`: las del carrito, para guardar junto a lo autoguardado la fila del catálogo de cada producto.
 */
export function useBorradorVenta(valores: AutoguardadoVenta, topePedido = 0, lineas: LineaCarrito[] = []) {
  const lineasActuales = useRef(lineas)
  lineasActuales.current = lineas
  // `base`: lo que tiene el servidor al nacer el borrador (vacío); sin base, lo que hay en pantalla (retomar).
  // `guardaTipo`: el servidor guarda el tipo del borrador (true), no (false), o no se pudo saber (null / aún sin preguntar: se recorta).
  const [borrador, setBorrador] = useState<{ id: string; version: number; base?: AutoguardadoVenta; guardaTipo?: boolean | null } | null>(null)
  // Intentos de preguntarlo por borrador (máx. 2: el primero y un reintento en el siguiente cambio), y los valores del último fallo.
  const intentos = useRef(0)
  const valoresDelFallo = useRef<string | null>(null)
  const preguntando = useRef(false)
  const [errorAlCrear, setErrorAlCrear] = useState<string | null>(null)
  const depositoId = useDepositoDeVenta()
  const iniciar = useIniciarBorradorVenta()
  const descartarMut = useDescartarBorradorVenta()
  const qc = useQueryClient()
  // El borrador que se está creando (desde `crear` hasta que existe): mientras tanto, el carrito se guarda en el teléfono.
  const sinBorrador = useRef<{ clienteId: string; tipoOperacion: TipoOperacion } | null>(null)
  // El de ahora mismo: `useConfirmarVenta` sigue con el objeto del render en que se tocó Confirmar, y mientras tanto pudo nacer.
  const vigente = useRef(borrador)
  vigente.current = borrador
  const borradorId = borrador?.id
  useEffect(() => (borradorId ? usarBorrador(borradorId) : undefined), [borradorId])
  // Cambia cuando la venta que pidió el borrador deja de esperarlo: el que nazca con un turno viejo ya no es de nadie.
  const turno = useRef(0)
  useEffect(() => () => { turno.current += 1 }, [])
  const guardar = useCallback(
    async (v: AutoguardadoVenta, version: number) => {
      const r = await guardarBorradorVenta(borrador!.id, version, { ...v })
      // El detalle en caché ya no es el del servidor: quien reabra el borrador tiene que traer el vigente (sin recargar ahora: nadie lo está mirando).
      void marcarVieja(qc, ventasKeys.detail(borrador!.id))
      return r.version
    },
    [borrador, qc],
  )
  // Tras un fallo sin respuesta, lo que el servidor tiene de verdad (el PUT pudo haberse aplicado).
  const releer = useCallback(() => releerBorrador(borrador!.id), [borrador])
  const claveValores = JSON.stringify(valores)
  useEffect(() => {
    if (!borrador || topePedido <= 0 || typeof borrador.guardaTipo === 'boolean' || preguntando.current) return
    if (intentos.current >= 2 || (borrador.guardaTipo === null && valoresDelFallo.current === claveValores)) return
    const id = borrador.id
    preguntando.current = true
    intentos.current += 1
    void servidorGuardaElTipo(id).then((guardaTipo) => {
      preguntando.current = false
      valoresDelFallo.current = guardaTipo === null ? claveValores : null
      setBorrador((b) => (b && b.id === id ? { ...b, guardaTipo } : b))
    })
  }, [borrador, topePedido, claveValores])
  useEffect(() => {
    const p = sinBorrador.current
    if (borrador || !p) return
    guardarCarritoSinBorrador({
      ...p, depositoId, valores: JSON.parse(claveValores) as AutoguardadoVenta, productos: productosDe(lineasActuales.current), en: Date.now(),
    })
  }, [borrador, claveValores, depositoId])
  const retenido = topePedido > 0 && !borrador?.guardaTipo && superaElTope(valores, topePedido)
  const aGuardar = retenido ? hastaElTope(valores, topePedido) : valores
  const autoguardado = useAutoguardado({
    borradorId: borrador?.id, versionInicial: borrador?.version ?? 0, base: borrador?.base, valores: aGuardar, guardar, releer,
  })

  const loReservaLaCola = (id: string) => colaReservaBorrador(leerCola(useAuthStore.getState().user?.id), id)
  /** Nadie lo usa ni lo puede estar por usar (sin `claveDeCreacion`, cualquier venta que espere su borrador cuenta), y sigue el mismo usuario. */
  const libre = (id: string, claveDeCreacion?: string) => {
    const usuarioId = useAuthStore.getState().user?.id
    return () => !borradorEnUso(id) && !hayCreacionVigente(claveDeCreacion) && !loReservaLaCola(id) && useAuthStore.getState().user?.id === usuarioId
  }

  /** Ante la duda no se borra: si alguien lo usa, lo puede estar por usar o no volvió vacío, queda (lo limpia la lista de Borradores). */
  const descartarElQueLlegoTarde = ({ ventaId: id, version }: { ventaId: string; version: number }, claveDeCreacion: string) => {
    const sigueLibre = libre(id, claveDeCreacion)
    if (seUsoElBorrador(id) || !sigueLibre()) return
    void descartarSiNoCambio(id, { descartar: descartarMut.mutateAsync, conocido: { version, sinConfirmar: [] }, libre: sigueLibre, soloVacio: {} })
  }

  const crear = async (clienteId: string, tipoOperacion: TipoOperacion) => {
    const mio = ++turno.current
    const sigueEsperando = () => turno.current === mio
    const claveDeCreacion = [clienteId, depositoId, tipoOperacion].join('|')
    const termino = anotarCreacion(claveDeCreacion, sigueEsperando)
    setErrorAlCrear(null)
    sinBorrador.current = { clienteId, tipoOperacion }
    // Una venta duplicada ya trae el carrito lleno: se guarda ya, sin esperar el próximo cambio. Una que arranca vacía no
    // pisa lo guardado de antes (sin señal y sin catálogo, empezar otra venta no borra la que no se pudo restaurar).
    if (valores.items.length > 0) {
      guardarCarritoSinBorrador({ clienteId, tipoOperacion, depositoId, valores, productos: productosDe(lineasActuales.current), en: Date.now() })
    }
    try {
      const r = await iniciar.mutateAsync({ clienteId, depositoId, tipoOperacion })
      // El POST no devuelve el tipo: un Presupuesto no lo necesita, y para un Pedido se pregunta si el servidor lo guardó.
      const guardaTipo = tipoOperacion === 'Pedido' && sigueEsperando() ? await servidorGuardaElTipo(r.ventaId) : false
      if (!sigueEsperando()) return descartarElQueLlegoTarde(r, claveDeCreacion)
      // Lo que se cargó mientras el POST estaba en vuelo no está en el servidor: el autoguardado lo manda.
      intentos.current = 1
      valoresDelFallo.current = guardaTipo === null ? JSON.stringify(valores) : null
      sinBorrador.current = null
      borrarCarritoSinBorrador()
      setBorrador({ id: r.ventaId, version: r.version, base: aAutoguardado([]), guardaTipo })
    } catch (e) {
      if (sigueEsperando()) setErrorAlCrear(mensajeDelServidor(e, 'No se pudo crear el borrador.'))
    } finally {
      termino()
    }
  }
  /** Retoma un borrador que ya existe en el servidor (no crea otro). */
  const retomar = (id: string, version: number) => {
    turno.current += 1
    sinBorrador.current = null
    borrarCarritoSinBorrador()
    intentos.current = 0
    valoresDelFallo.current = null
    setBorrador({ id, version })
  }
  const descartar = async () => {
    if (vigente.current) await descartarMut.mutateAsync(vigente.current.id)
    soltar()
  }
  /** La pantalla deja de tener borrador: ni el que tenía ni el que esté por nacer. */
  const soltar = () => {
    turno.current += 1
    sinBorrador.current = null
    borrarCarritoSinBorrador()
    vigente.current = null
    setBorrador(null)
  }
  /**
   * Suelta el borrador ya y lo borra en el servidor en segundo plano, cuando termina el autoguardado en vuelo. Solo para
   * cuando la venta ya está grabada (sus productos están en ella): no demora, no falla y no avisa.
   */
  const descartarSinEsperar = () => {
    const id = vigente.current?.id
    autoguardado.cerrar()
    const enVuelo = id ? autoguardado.esperarEnVuelo() : null
    soltar()
    if (id) void enVuelo?.then(() => descartarConReintento(descartarMut.mutateAsync, id))
  }
  /**
   * Se sale sin productos (S5): no queda un borrador en 0, salvo que sea de una venta de la cola. Si el borrador todavía no
   * nació, lo guardado en el teléfono puede ser de una venta anterior que no se pudo restaurar: no se toca.
   * Sale ya; en segundo plano se relee el borrador y se borra solo si está en cero y nadie más lo cambió (S7).
   */
  const soltarVacio = () => {
    const id = vigente.current?.id
    if (!id) {
      turno.current += 1
      sinBorrador.current = null
      autoguardado.cerrar()
      return
    }
    // Se toma antes de soltar: al quedar sin borrador, el autoguardado se olvida de la versión y del conflicto.
    const conocido = autoguardado.loConocido()
    const enVuelo = autoguardado.esperarEnVuelo()
    autoguardado.cerrar()
    soltar()
    if (!conocido || loReservaLaCola(id)) return
    const opciones = { descartar: descartarMut.mutateAsync, conocido, libre: libre(id), soloVacio: { vaciado: aGuardar } }
    // La pantalla lo deja de usar recién al volver a pintarse (`usarBorrador`, `useVentaEnEdicion`): se mira después de eso.
    void enVuelo.then(() => new Promise((r) => setTimeout(r, 0))).then(() => descartarSiNoCambio(id, opciones))
  }

  /** El borrador de ahora y lo que se sabe de él, para guardarlos con la venta en la cola: se borra cuando se grabe, si nadie lo cambió. */
  const paraLaCola = () => {
    const id = vigente.current?.id
    return id ? { borradorId: id, borradorConocido: autoguardado.loConocido() ?? undefined } : {}
  }

  /**
   * La venta terminó (grabada, o en la cola sin señal; `useConfirmarVenta`): lo guardado en el teléfono se borra y no se
   * vuelve a guardar, aunque el borrador nunca haya nacido. Una venta que ya está en la cola no vuelve como carrito.
   */
  const cerrar = () => {
    turno.current += 1
    sinBorrador.current = null
    borrarCarritoSinBorrador()
    autoguardado.cerrar()
  }

  const etiqueta = iniciar.isPending ? 'Creando borrador…'
    : errorAlCrear ? 'Sin autoguardado'
    : !borrador ? undefined
    : autoguardado.estado === 'guardando' ? 'Guardando…'
    : autoguardado.estado === 'error' || autoguardado.estado === 'conflicto' ? 'Sin guardar' : 'Borrador guardado'

  return { borrador, errorAlCrear, retenido, crear, retomar, descartar, descartarSinEsperar, soltarVacio, paraLaCola, etiqueta, ...autoguardado, cerrar }
}
