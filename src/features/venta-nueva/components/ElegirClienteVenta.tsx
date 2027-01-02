import React, { memo, useCallback, useEffect, useRef, useState } from 'react'
import { FlashList } from '@shopify/flash-list'
import { PROPS_TECLADO_LISTA, useRellenoTeclado } from '@/core/ui/fw/useEspacioTeclado'
import { Pressable, Text, View } from 'react-native'
import { ErrorDeConsulta, EstadoDeConsulta } from '@/core/ui/estados/EstadoDeConsulta'
import { Plus } from 'lucide-react-native'
import { useQueryClient } from '@tanstack/react-query'
import type { SocioListDto } from '@/libs/api-client/types'
import { fetchSocio, sociosKeys, useClientesRecientes } from '@/libs/api-client/socios'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { AvisoPagadoAlChofer, CampoBuscador, Notice, StatusChip, formatImporte } from '@/core/ui/fw'
import { partesArgentina, parseDateSafe } from '@/core/utils/fecha'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { FiltrosCartera, SIN_FILTROS, type FiltrosDeCartera } from '@/features/clientes/components/FiltrosCartera'
import { useCartera } from '@/features/clientes/hooks/useCartera'
import { direccionDeEntrega, nombreDelCliente } from '@/core/utils/cliente'
import { MarcaRadio } from './MarcaRadio'
import { aElegido, fusionarRecientes, guardarReciente, leerRecientes, quitarReciente, type ClienteElegido } from '@/features/clientes/lib/recientes'

interface Props {
  onElegir: (cliente: ClienteElegido) => void
  onNuevoCliente: () => void
  /** Tablet: el cliente que ya está abierto en el panel de la derecha. */
  seleccionadoId?: string
  /** El último pedido del cliente elegido: su fila lo dice ("Último pedido 24/10 · $ 161.200,00"). */
  ultimoPedido?: { fecha: string; total: number } | null
}

class ClienteNoDisponible extends Error {}

/** "Último pedido 24/10 · $ 161.200,00": el día es el argentino (X9). */
function textoUltimoPedido(u: { fecha: string; total: number }): string {
  const d = parseDateSafe(u.fecha)
  const f = d ? partesArgentina(d.getTime()) : null
  const dia = f ? `${String(f.dia).padStart(2, '0')}/${String(f.mes + 1).padStart(2, '0')}` : null
  return ['Último pedido', dia].filter(Boolean).join(' ') + ` · ${formatImporte(u.total)}`
}

type Ultimo = { fecha: string; total: number } | null | undefined

/** Fila memoizada de la cartera: solo la elegida recibe `ultimoPedido`, así elegir otra no repinta las demás. */
const FilaCliente = memo(function FilaCliente({ item, sel, ultimoPedido, onElegir }: { item: SocioListDto; sel: boolean; ultimoPedido: Ultimo; onElegir: (c: SocioListDto) => void }) {
  const c = useColors()
  const direccion = direccionDeEntrega(item)
  const nombre = nombreDelCliente(item)
  const vencida = item.tieneDeudaVencida === true
  return (
    <Pressable
      android_ripple={{ color: c.surfaceAlt }}
      accessibilityRole="button"
      accessibilityState={{ selected: sel }}
      accessibilityLabel={[direccion, nombre, vencida && 'deuda vencida'].filter(Boolean).join(', ')}
      onPress={() => onElegir(item)}
      style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], marginHorizontal: space[4], marginBottom: space[2], paddingHorizontal: space[4], paddingVertical: space[3], borderRadius: radii.fila, borderWidth: 3, borderColor: sel ? c.text : 'transparent', backgroundColor: c.surface }}
    >
      <MarcaRadio elegido={sel} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{direccion}</Text>
        {nombre ? <Text numberOfLines={1} style={{ ...typeScale.secundario, color: c.textSecondary }}>{nombre}</Text> : null}
        <AvisoPagadoAlChofer monto={item.puedeVerSaldo !== false ? item.pagadoAlChoferSinRendir : null} compacto />
        {sel && ultimoPedido ? <Text numberOfLines={1} style={{ ...typeScale.secundario, color: c.brandInk }}>{textoUltimoPedido(ultimoPedido)}</Text> : null}
      </View>
      {vencida ? <StatusChip estado="anulado" label="Deuda vencida" /> : null}
    </Pressable>
  )
})

/**
 * V2 "¿A quién le vendés?" (CalleCliente / TabCalleCliente): búsqueda en el servidor sobre la cartera del vendedor,
 * filtros de la cartera (deuda vencida y localidad; los decide el servidor), recientes y alta. Devuelve solo el
 * cliente: el tipo (Pedido o Presupuesto) se elige después, en V3. La cartera la acota el servidor (`agenda`):
 * un cliente de otro vendedor no llega, así que no hay filas bloqueadas (regla de gestión de cartera: pendiente T1).
 *
 * La verificación de un reciente es la de `SeleccionarClienteSheet`, que queda sin uso en la app cuando se
 * borre la venta vieja (T3): ahí se borra la hoja y esta copia es la única.
 */
export function ElegirClienteVenta({ onElegir, onNuevoCliente, seleccionadoId, ultimoPedido }: Props) {
  const c = useColors()
  const teclado = useRellenoTeclado()
  const usuarioId = useAuthStore((s) => s.user?.id)
  const [busqueda, setBusqueda] = useState('')
  const [filtros, setFiltros] = useState<FiltrosDeCartera>(SIN_FILTROS)
  // La venta nueva busca sin el depósito de la sesión, como la web (venta-form.tsx): toda la cartera que el usuario ve.
  const { clientes, isLoading, error, sinConexion, refetch, cargarMas, totalCount } = useCartera(busqueda, filtros, undefined, { sinDepositoDeSesion: true })
  const buscando = busqueda.trim().length > 0
  const qc = useQueryClient()
  const [guardados, setGuardados] = useState(() => leerRecientes(usuarioId))
  const [aviso, setAviso] = useState<string | null>(null)
  const [noDisponibles, setNoDisponibles] = useState<string[]>([])
  // clientes-recientes pide Clientes:Read: sin él no se llama (daría 403) y quedan los recientes del teléfono.
  const puedeVerClientes = useAuthStore((s) => s.canDo('MOD_CLIENTES', 'read'))
  const delServidor = useClientesRecientes(puedeVerClientes, { sinDepositoDeSesion: true })
  useEffect(() => { setGuardados(leerRecientes(usuarioId)) }, [usuarioId])
  const recientes = buscando ? [] : fusionarRecientes(delServidor.data, guardados, noDisponibles)

  const elegir = useCallback((cliente: ClienteElegido) => {
    guardarReciente(usuarioId, cliente)
    onElegir(aElegido(cliente))
  }, [usuarioId, onElegir])
  const renderCliente = useCallback(
    ({ item }: { item: SocioListDto }) => {
      const sel = item.id === seleccionadoId
      return <FilaCliente item={item} sel={sel} ultimoPedido={sel ? ultimoPedido : null} onElegir={elegir} />
    },
    [seleccionadoId, ultimoPedido, elegir],
  )

  // Un reciente es una foto vieja: se confirma con el servidor que sigue en la cartera y se usa el dato fresco.
  const verificando = useRef(false)
  const elegirReciente = async (reciente: ClienteElegido) => {
    if (verificando.current) return
    verificando.current = true
    setAviso(null)
    try {
      const fresco = await qc.fetchQuery({ queryKey: sociosKeys.detail(reciente.id), queryFn: () => fetchSocio(reciente.id), staleTime: 0 })
      if (!fresco.activo) throw new ClienteNoDisponible()
      elegir(fresco)
    } catch (e) {
      // Solo si el servidor lo niega (403/404) o está de baja se quita; una falla de red o 5xx deja el reciente.
      if (e instanceof ClienteNoDisponible || [403, 404].includes((e as { status?: number })?.status ?? 0)) {
        quitarReciente(usuarioId, reciente.id)
        setGuardados(leerRecientes(usuarioId))
        setNoDisponibles((ids) => [...ids, reciente.id])
        setAviso('Ese cliente ya no está disponible en tu cartera.')
      } else {
        setAviso('No se pudo verificar el cliente. Probá de nuevo.')
      }
    } finally {
      verificando.current = false
    }
  }

  const titulo = (t: string) => (
    <Text accessibilityRole="header" style={{ ...typeScale.etiquetaChip, textTransform: 'uppercase', letterSpacing: 0.5, color: c.textSecondary, paddingHorizontal: space[2] }}>{t}</Text>
  )

  return (
    <View ref={teclado.ref} onLayout={teclado.onLayout} style={{ flex: 1, backgroundColor: c.bg }}>
      <FiltrosCartera valor={filtros} onCambio={setFiltros} totalCartera={totalCount} sobre="pantalla" />
      <View style={{ padding: space[4], gap: space[3] }}>
        <CampoBuscador
          value={busqueda}
          onChangeText={setBusqueda}
          label="Buscar cliente"
          placeholder="Dirección, nombre o código"
          style={{ height: 56 }}
        />
        {aviso ? <Notice tone="peligro">{aviso}</Notice> : null}
        {error ? <Notice tone="peligro">{mensajeDelServidor(error, 'No se pudo cargar la cartera.')}</Notice> : null}
      </View>
      <FlashList
        style={{ flex: 1 }}
        data={clientes}
        keyExtractor={(item) => item.id}
        {...PROPS_TECLADO_LISTA}
        contentContainerStyle={{ paddingBottom: teclado.relleno }}
        onEndReached={cargarMas}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={{ gap: space[2], paddingHorizontal: space[4], paddingBottom: space[2] }}>
            {recientes.length > 0 ? (
              <>
                {titulo('Recientes')}
                <View style={{ gap: space[2] }}>
                  {recientes.map((r) => {
                    const direccion = direccionDeEntrega(r)
                    const nombre = nombreDelCliente(r)
                    const sel = r.id === seleccionadoId
                    return (
                      <Pressable key={`r-${r.id}`} android_ripple={{ color: c.surfaceAlt }} accessibilityRole="button" accessibilityLabel={`Reciente: ${direccion}`} accessibilityState={{ selected: sel }} onPress={() => { void elegirReciente(r) }}
                        style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3], borderRadius: radii.fila, borderWidth: 3, borderColor: sel ? c.text : 'transparent', backgroundColor: c.surface }}>
                        <MarcaRadio elegido={sel} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{direccion}</Text>
                          {nombre ? <Text numberOfLines={1} style={{ ...typeScale.secundario, color: c.textSecondary }}>{nombre}</Text> : null}
                          {sel && ultimoPedido ? <Text numberOfLines={1} style={{ ...typeScale.secundario, color: c.brandInk }}>{textoUltimoPedido(ultimoPedido)}</Text> : null}
                        </View>
                      </Pressable>
                    )
                  })}
                </View>
              </>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              {titulo(buscando ? 'Resultados' : 'Tu cartera')}
              <Pressable accessibilityRole="button" accessibilityLabel="Nuevo cliente" onPress={onNuevoCliente} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space[1], justifyContent: 'center' }}>
                <Plus size={18} color={c.brandInk} />
                <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>Nuevo cliente</Text>
              </Pressable>
            </View>
          </View>
        }
        renderItem={renderCliente}
        ListEmptyComponent={
          isLoading ? <EstadoDeConsulta cargando tituloError="No pudimos cargar los clientes" tituloVacio="" /> : sinConexion ? (
            <ErrorDeConsulta error={error} sinConexion titulo="No pudimos cargar la cartera" onReintentar={() => { void refetch() }} />
          ) : error ? undefined : (
            <Text style={{ ...typeScale.secundario, color: c.textSecondary, paddingHorizontal: space[4] }}>
              {buscando ? 'Ningún cliente coincide con la búsqueda.' : 'Todavía no hay clientes en tu cartera.'}
            </Text>
          )
        }
      />
    </View>
  )
}
