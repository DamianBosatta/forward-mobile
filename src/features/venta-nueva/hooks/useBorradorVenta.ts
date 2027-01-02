import { useCallback, useEffect, useRef, useState } from 'react'
import { useDepositoDeVenta } from './useDepositoDeVenta'
import { useQueryClient } from '@tanstack/react-query'
import { guardarBorradorVenta, servidorGuardaElTipo, useDescartarBorradorVenta, useIniciarBorradorVenta, ventasKeys } from '@/libs/api-client/ventas'
import { ApiError } from '@/core/api/client'
import { esError } from '@/core/api/errores'
import { CATALOGO_DE_ERRORES } from '@/libs/api-client/generated/codigos-error'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useAutoguardado } from './useAutoguardado'
import type { VentaCargada } from '../lib/hidratar'
import type { LineaCarrito } from '../lib/carrito'
import type { CatalogoStockItem } from '@/libs/api-client'
import { aAutoguardado, hastaElTope, superaElTope, type AutoguardadoVenta } from '../lib/payload'
import { marcarVieja } from '@/libs/api-client/invalidaciones'
import { storage } from '@/core/utils/storage'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { colaReservaBorrador, leerCola } from '@/features/venta-sin-senal/lib/cola'
import { claveCanonica } from '../lib/comparar'
import { descartarConReintento } from '../lib/descartarConReintento'
import { descartarSiNoCambio, releerBorrador } from '../lib/descartarSiNoCambio'
import {
  anotarCreacion, borradorEnUso, descartarAPedido, hayCreacionVigente, marcarConvertido, olvidarVentaEnCurso, pudoVenderse, seEstaDescartando, seUsoElBorrador, usarBorrador,
} from '../lib/ventaEnCurso'
import { nuevaClaveIdempotencia } from '@/core/utils/idempotencia'
import { descartarClaveDeVenta, moverClaveDeVenta, ventaDelBorrador, ventaDelCarrito } from '../lib/claveDeVenta'

type TipoOperacion = 'Pedido' | 'Presupuesto'

/**
 * El borrador ya es una venta. Con 400 y no con el 409 del servidor: para el autoguardado un 409 es «se cambió desde otro lado»
 * (`useAutoguardado`).
 */
const borradorYaConvertido = (mensaje: string = CATALOGO_DE_ERRORES.BorradorYaConvertido.mensaje, data?: unknown) =>
  new ApiError(400, mensaje, undefined, 'BorradorYaConvertido', data)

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
  /** Qué venta es (`ventaDelCarrito`): con esto, al volver, encuentra su clave de idempotencia. Lo guardado antes no lo tiene. */
  carritoId?: string
  /** Cuándo se guardó, en ms. */
  en: number
}

/** La clave del usuario de AHORA (se lee en cada llamada: el módulo carga antes del login). Sin sesión, no se guarda. */
const claveCarritoSinBorrador = (usuarioId = useAuthStore.getState().user?.id): string | null => {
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
export function leerCarritoSinBorrador(usuarioId?: string): CarritoSinBorrador | null {
  const clave = claveCarritoSinBorrador(usuarioId)
  if (!clave) return null
  try {
    const v: unknown = JSON.parse(storage.getString(clave) ?? 'null')
    return esCarritoSinBorrador(v) ? v : null
  } catch {
    return null
  }
}

export function borrarCarritoSinBorrador(usuarioId?: string): void {
  const clave = claveCarritoSinBorrador(usuarioId)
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
 * `venta`: de quién es la venta en pantalla. Con ella, si el servidor dice que el borrador se descartó (desde otro lado o por
 * la limpieza de 48 h), lo cargado pasa a un borrador nuevo (`reemplazado`) en vez de perderse con el viejo.
 */
export function useBorradorVenta(
  valores: AutoguardadoVenta, topePedido = 0, lineas: LineaCarrito[] = [], venta?: { clienteId: string; tipoOperacion: TipoOperacion },
) {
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
  const [reemplazado, setReemplazado] = useState(false)
  const depositoId = useDepositoDeVenta()
  const iniciar = useIniciarBorradorVenta()
  const descartarMut = useDescartarBorradorVenta()
  const qc = useQueryClient()
  // El borrador que se está creando (desde `crear` hasta que existe): mientras tanto, el carrito se guarda en el teléfono.
  const sinBorrador = useRef<{ clienteId: string; tipoOperacion: TipoOperacion } | null>(null)
  // Qué venta es la de la pantalla mientras no tiene borrador: una por venta, y viaja con el carrito guardado en el teléfono.
  const carritoId = useRef('')
  if (!carritoId.current) carritoId.current = nuevaClaveIdempotencia()
  // Quien armó esta venta: al cerrarla puede haber entrado otro.
  const duenio = useRef(useAuthStore.getState().user?.id)
  /** Borra lo guardado en el teléfono solo si es de esta venta: puede ser de otra que se empezó después. */
  const borrarSuCarrito = () => {
    if (leerCarritoSinBorrador(duenio.current)?.carritoId === carritoId.current) borrarCarritoSinBorrador(duenio.current)
  }
  // El de ahora mismo: `useConfirmarVenta` sigue con el objeto del render en que se tocó Confirmar, y mientras tanto pudo nacer.
  const vigente = useRef(borrador)
  vigente.current = borrador
  const borradorId = borrador?.id
  useEffect(() => (borradorId ? usarBorrador(borradorId) : undefined), [borradorId])
  // Cambia cuando la venta que pidió el borrador deja de esperarlo: el que nazca con un turno viejo ya no es de nadie.
  const turno = useRef(0)
  useEffect(() => () => { turno.current += 1 }, [])
  // El turno con el que se tomó el borrador de ahora: si ya no es el mismo, la venta se cerró o se soltó y no se reemplaza.
  const turnoDelBorrador = useRef(0)
  const reemplazar = useRef<(id: string, contenido?: AutoguardadoVenta) => Promise<{ id: string; version: number } | null>>(async () => null)
  const guardar = useCallback(
    async (v: AutoguardadoVenta, version: number) => {
      try {
        const r = await guardarBorradorVenta(borrador!.id, version, { ...v })
        // El detalle en caché ya no es el del servidor: quien reabra el borrador tiene que traer el vigente (sin recargar ahora: nadie lo está mirando).
        void marcarVieja(qc, ventasKeys.detail(borrador!.id))
        return r.version
      } catch (e) {
        // Ya es una venta: no es "se cambió desde otro lado" ni nace otro en su lugar. Se dice en cuál terminó.
        if (e instanceof ApiError && esError(e, 'BorradorYaConvertido')) {
          marcarConvertido(borrador!.id)
          throw borradorYaConvertido(mensajeDelServidor(e, CATALOGO_DE_ERRORES.BorradorYaConvertido.mensaje), e.data)
        }
        const nuevo = esError(e, 'VentaBorradorDescartado') ? await reemplazar.current(borrador!.id, v) : null
        if (!nuevo) throw e
        return nuevo.version
      }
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
      ...p, carritoId: carritoId.current, depositoId, valores: JSON.parse(claveValores) as AutoguardadoVenta, productos: productosDe(lineasActuales.current), en: Date.now(),
    })
  }, [borrador, claveValores, depositoId])
  // Sin borrador no hay nada que recortar (mientras nace el que reemplaza a uno descartado, lo que se manda no cambia).
  const retenido = topePedido > 0 && !!borrador && !borrador.guardaTipo && superaElTope(valores, topePedido)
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
  const descartarElQueLlegoTarde = ({ ventaId: id, version }: { ventaId: string; version: number }, claveDeCreacion: string, contenido?: AutoguardadoVenta) => {
    const sigueLibre = libre(id, claveDeCreacion)
    if (seUsoElBorrador(id) || !sigueLibre()) return
    // Con `contenido`, lo que tiene se lo cargó esta venta: se borra igual, si nadie más lo cambió.
    void descartarSiNoCambio(id, {
      descartar: descartarMut.mutateAsync, conocido: { version, sinConfirmar: contenido ? [claveCanonica(contenido)] : [] }, libre: sigueLibre,
      ...(contenido ? {} : { soloVacio: {} }),
    })
  }

  /**
   * `contenido`: lo que el borrador tiene que traer cargado (el que reemplaza a uno descartado). Se guarda antes de tomarlo:
   * si no se puede, la venta no queda con un borrador vacío. Devuelve el borrador tomado; `null` si no se pudo o ya no se espera.
   * `deCarrito`: la venta ya venía de antes (el carrito que vuelve, o el borrador que se reemplaza) y sigue con su clave; sin
   * él es otra venta.
   */
  const crear = async (clienteId: string, tipoOperacion: TipoOperacion, contenido?: AutoguardadoVenta, deCarrito?: string): Promise<{ id: string; version: number } | null> => {
    const mio = ++turno.current
    const sigueEsperando = () => turno.current === mio
    const claveDeCreacion = [clienteId, depositoId, tipoOperacion].join('|')
    const termino = anotarCreacion(claveDeCreacion, sigueEsperando)
    setErrorAlCrear(null)
    sinBorrador.current = { clienteId, tipoOperacion }
    carritoId.current = deCarrito ?? nuevaClaveIdempotencia()
    // Una venta duplicada ya trae el carrito lleno: se guarda ya, sin esperar el próximo cambio. Una que arranca vacía no
    // pisa lo guardado de antes (sin señal y sin catálogo, empezar otra venta no borra la que no se pudo restaurar).
    if (valores.items.length > 0) {
      guardarCarritoSinBorrador({ clienteId, tipoOperacion, carritoId: carritoId.current, depositoId, valores, productos: productosDe(lineasActuales.current), en: Date.now() })
    }
    let nacido: { ventaId: string; version: number } | null = null
    try {
      const r = await iniciar.mutateAsync({ clienteId, depositoId, tipoOperacion })
      nacido = { ventaId: r.ventaId, version: r.version }
      // El POST no devuelve el tipo: un Presupuesto no lo necesita, y para un Pedido se pregunta si el servidor lo guardó.
      const guardaTipo = tipoOperacion === 'Pedido' && sigueEsperando() ? await servidorGuardaElTipo(r.ventaId) : false
      if (contenido && sigueEsperando()) nacido.version = (await guardarBorradorVenta(r.ventaId, r.version, { ...contenido })).version
      if (!sigueEsperando()) {
        descartarElQueLlegoTarde(nacido, claveDeCreacion, contenido)
        return null
      }
      // Lo que se cargó mientras el POST estaba en vuelo no está en el servidor: el autoguardado lo manda.
      intentos.current = 1
      valoresDelFallo.current = guardaTipo === null ? JSON.stringify(valores) : null
      sinBorrador.current = null
      moverClaveDeVenta(ventaDelCarrito(carritoId.current), ventaDelBorrador(r.ventaId))
      borrarCarritoSinBorrador()
      const nuevo = { id: r.ventaId, version: nacido.version, base: contenido ?? aAutoguardado([]), guardaTipo }
      turnoDelBorrador.current = mio
      vigente.current = nuevo
      setBorrador(nuevo)
      return nuevo
    } catch (e) {
      if (sigueEsperando()) setErrorAlCrear(mensajeDelServidor(e, 'No se pudo crear el borrador.'))
      termino()
      // Nació, pero lo cargado no entró: sigue en pantalla y en el teléfono, y ese borrador no queda en la lista.
      if (contenido && nacido) descartarElQueLlegoTarde(nacido, claveDeCreacion, contenido)
      return null
    } finally {
      termino()
    }
  }
  /** Retoma un borrador que ya existe en el servidor (no crea otro). */
  const retomar = (id: string, version: number) => {
    turno.current += 1
    turnoDelBorrador.current = turno.current
    sinBorrador.current = null
    carritoId.current = nuevaClaveIdempotencia()
    borrarCarritoSinBorrador()
    intentos.current = 0
    valoresDelFallo.current = null
    setBorrador({ id, version })
  }
  /** Qué venta es la de ahora mismo, para su clave de idempotencia (`claveDeVenta`). */
  const ventaDeAhora = () => (vigente.current ? ventaDelBorrador(vigente.current.id) : ventaDelCarrito(carritoId.current))
  const descartar = async () => {
    const descartada = ventaDeAhora()
    if (vigente.current) await descartarAPedido(vigente.current.id, descartarMut.mutateAsync)
    descartarClaveDeVenta(descartada)
    soltar()
  }
  /** La pantalla deja de tener borrador: ni el que tenía ni el que esté por nacer. */
  const soltar = () => {
    turno.current += 1
    sinBorrador.current = null
    borrarSuCarrito()
    vigente.current = null
    setBorrador(null)
    setReemplazado(false)
  }
  /**
   * El borrador se descartó con la venta en pantalla: se suelta y nace otro con lo cargado. Se intenta una vez por borrador
   * descartado (al soltarlo ya no es el vigente); si no se puede, la venta sigue como cualquiera que no pudo crear el suyo.
   * No se reemplaza el que el vendedor está descartando, ni el de una venta que ya se cerró. Tampoco el que ya es una venta (o pudo
   * venderlo la cola): con otro borrador el servidor no sabría que es lo mismo y se grabaría dos veces. Se dice y queda en pantalla.
   */
  reemplazar.current = async (id, contenido = aGuardar) => {
    if (!venta || vigente.current?.id !== id || turno.current !== turnoDelBorrador.current || seEstaDescartando(id)) return null
    if (pudoVenderse(id)) throw borradorYaConvertido()
    olvidarVentaEnCurso(id)
    // Es la misma venta: si un intento quedó sin respuesta, el reintento tiene que ir con la misma clave.
    moverClaveDeVenta(ventaDelBorrador(id), ventaDelCarrito(carritoId.current))
    soltar()
    const nuevo = await crear(venta.clienteId, venta.tipoOperacion, contenido, carritoId.current)
    if (nuevo) setReemplazado(true)
    return nuevo
  }
  /** Al confirmar, el servidor dijo que `id` se descartó: el borrador que ocupa su lugar, con todo guardado (`null`: no hay). */
  const reemplazoDe = async (id: string): Promise<{ id: string; version: number } | null> => {
    if (vigente.current?.id === id) return reemplazar.current(id)
    return vigente.current ? { id: vigente.current.id, version: await autoguardado.flush() } : null
  }
  /** El id del borrador de ahora mismo, aunque la pantalla todavía no se haya vuelto a pintar. */
  const idVigente = () => vigente.current?.id
  /**
   * Suelta el borrador ya y lo borra en el servidor en segundo plano, cuando termina el autoguardado en vuelo. Solo para
   * cuando la venta ya está grabada (sus productos están en ella): no demora, no falla y no avisa. `yaDescartado`: el que el
   * servidor ya cerró al grabarla; si es el de ahora, no hay nada que pedirle.
   */
  const descartarSinEsperar = (yaDescartado?: string) => {
    const id = vigente.current?.id
    autoguardado.cerrar()
    const enVuelo = id ? autoguardado.esperarEnVuelo() : null
    soltar()
    if (id && id.toLowerCase() !== yaDescartado?.toLowerCase()) void enVuelo?.then(() => descartarConReintento(descartarMut.mutateAsync, id))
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
    const descartarConSuClave = async (ventaId: string) => {
      await descartarMut.mutateAsync(ventaId)
      descartarClaveDeVenta(ventaDelBorrador(ventaId))
    }
    const opciones = { descartar: descartarConSuClave, conocido, libre: libre(id), soloVacio: { vaciado: aGuardar } }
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
    borrarSuCarrito()
    autoguardado.cerrar(vigente.current?.id)
  }

  const etiqueta = iniciar.isPending ? 'Creando borrador…'
    : errorAlCrear ? 'Sin autoguardado'
    : !borrador ? undefined
    : autoguardado.estado === 'guardando' ? 'Guardando…'
    : autoguardado.estado === 'error' || autoguardado.estado === 'conflicto' ? 'Sin guardar' : 'Borrador guardado'

  return {
    borrador, errorAlCrear, reemplazado, retenido, crear, retomar, descartar, descartarSinEsperar, soltarVacio, paraLaCola, reemplazoDe, idVigente, ventaDeAhora, etiqueta,
    ...autoguardado, cerrar,
  }
}
