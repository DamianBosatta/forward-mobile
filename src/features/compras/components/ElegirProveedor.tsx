import React, { useCallback, useMemo, useState } from 'react'
import { formatearCuit } from '@/libs/reglas/cuit'
import { useDebouncedValue } from '@/core/hooks/useDebouncedValue'
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native'
import { Lock } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { LISTA_LARGA_PROPS } from '@/core/ui/listaLargaProps'
import { Button, Field, FormContainer, MarcaRadio, Notice, PieFijo, formatImporte } from '@/core/ui/fw'
import { BORDE_ELEGIDO, fondoElegido, radii, space, typeScale, useColors } from '@/libs/theme'
import { useSocio, useSocios } from '@/libs/api-client/socios'
import { useInfiniteCompras } from '@/libs/api-client/compras'
import { usePermissions } from '@/core/auth/RequirePermission'
import { useComprasDelProveedor } from '@/features/proveedores/hooks/useProveedores'
import { formatToLocalDate } from '@/core/utils/fecha'
import { franjaTexto } from '../lib/fecha'
import { numeroDeCompra } from '../lib/numero'
import { FALTAN_DATOS_DE_COMPRA } from '@/features/proveedores/lib/proveedor'
import { MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { PasosCompra } from './PasosCompra'

/** Cuántos proveedores van en "Recientes" y de cuántas compras se sacan. */
const RECIENTES = 3
const COMPRAS_PARA_RECIENTES = 20

interface Props {
  onElegir: (id: string) => void
  /** Proveedor elegido al que le faltan datos de compra: no se le puede comprar todavía. */
  faltantes: { nombre: string; lista: string[] } | null
  error: string | null
}

interface FilaProveedor {
  id: string
  nombre: string
  cuit?: string | null
  falta?: boolean
  ultima?: string
}

/** Los proveedores de las últimas compras, sin repetir y en el orden en que llegan (la más reciente primero). */
function recientesDe(compras: readonly { id: string; numero?: number | null; proveedorId: string; razonSocialProveedor: string }[]): FilaProveedor[] {
  const vistos = new Set<string>()
  const filas: FilaProveedor[] = []
  for (const c of compras) {
    if (vistos.has(c.proveedorId)) continue
    vistos.add(c.proveedorId)
    filas.push({ id: c.proveedorId, nombre: c.razonSocialProveedor, ultima: `Última compra ${numeroDeCompra(c)}` })
    if (filas.length === RECIENTES) break
  }
  return filas
}

/**
 * Paso 1 de la compra nueva (maqueta "Compras como venta", frames 1 a 4; copia el paso 1 de la venta): filas con radio,
 * "Recientes" y buscador. El proveedor se elige de la lista (no se dan de alta en mobile); elegido, se ven sus condiciones
 * de solo lectura y recién con "Continuar a productos" se crea el borrador. Sin datos de compra no se puede seguir.
 */
export function ElegirProveedor({ onElegir, faltantes, error }: Props) {
  const c = useColors()
  const router = useRouter()
  const [busqueda, setBusqueda] = useState('')
  const enviada = useDebouncedValue(busqueda.trim(), 300)
  const [elegido, setElegido] = useState<string | null>(null)
  const ficha = useSocio(elegido ?? '')
  // "Última compra" y "Recientes" salen de GET /Compras (MOD_COMPRAS:Read): sin el permiso no se piden.
  const { canDo } = usePermissions()
  const puedeVerCompras = canDo('MOD_COMPRAS', 'read')
  const ultimas = useComprasDelProveedor(elegido ?? '', puedeVerCompras, 1)
  const ultima = ultimas.data?.items?.[0]
  const delServidor = useInfiniteCompras({ pageSize: COMPRAS_PARA_RECIENTES }, { enabled: puedeVerCompras })
  const buscando = enviada.length >= 2
  const q = useSocios({ tipo: 2, activo: true, pageSize: 50, search: buscando ? enviada : undefined })
  const secundario = useMemo(() => [typeScale.secundario, { color: c.textSecondary }], [c.textSecondary])

  const lista: FilaProveedor[] = (q.data?.items ?? []).map((p) => ({ id: p.id, nombre: p.razonSocial, cuit: p.cuit, falta: !!p.requiereCompletar }))
  // MC-19: "Recientes" viene de las compras y no trae CUIT ni la marca de datos faltantes: se completan con la lista cargada.
  const recientes = (buscando || !puedeVerCompras ? [] : recientesDe(delServidor.data?.pages[0]?.items ?? []))
    .map((r) => { const l = lista.find((x) => x.id === r.id); return l ? { ...r, cuit: l.cuit, falta: l.falta } : r })
  const faltaElegido = ficha.data?.condicionesDeCompraFaltantes ?? []
  // MC-2: completar las condiciones se hace en la edición del proveedor, con el mismo permiso que la ficha.
  const puedeCompletar = !!ficha.data?.puedeEditar && canDo('MOD_PROVEEDORES', 'update')
  const completarCondiciones = (id: string) => router.push({ pathname: '/(tabs)/proveedores/nuevo', params: { id } } as never)
  const condicion = ficha.data?.condicionPago?.descripcion ?? null
  const franja = franjaTexto(ficha.data?.franjaEntrega)
  const textoUltima = ultimas.isLoading ? 'Cargando…'
    : ultimas.isError ? 'No se pudo cargar'
    : ultima ? `${formatToLocalDate(ultima.fecha)} · ${formatImporte(ultima.totalAmount, { moneda: ultima.totalCurrency })}`
    : 'Sin compras'
  const conNumero = ultima && typeof ultima.numero === 'number' && ultima.numero > 0 ? `${numeroDeCompra(ultima)} · ${textoUltima}` : textoUltima

  const fila = useCallback((p: FilaProveedor, i: number) => {
    const sel = p.id === elegido
    return (
      <Pressable
        key={`${p.id}-${i}`}
        accessibilityRole="radio"
        accessibilityLabel={p.falta ? `${p.nombre}, faltan datos de compra` : p.nombre}
        accessibilityState={{ checked: sel, selected: sel }}
        onPress={() => setElegido(p.id)}
        android_ripple={{ color: c.surface2 }}
        style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4] - BORDE_ELEGIDO, paddingVertical: space[3] - BORDE_ELEGIDO, borderRadius: radii.fila, ...fondoElegido(c, sel, c.surface) }}
      >
        <MarcaRadio elegido={sel} />
        <View style={{ flex: 1, minWidth: 0, gap: space[1] }}>
          <Text style={[typeScale.cuerpoDestacado, { color: sel ? c.brandInk : c.text }]}>{p.nombre}</Text>
          {p.cuit ? <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{`CUIT ${formatearCuit(p.cuit)}`}</Text> : null}
          {p.falta ? <Text style={[typeScale.secundario, { color: c.chip.porAutorizar.text }]}>{FALTAN_DATOS_DE_COMPRA}</Text> : null}
          {p.ultima ? <Text style={[typeScale.secundario, { color: c.textSecondary }]}>{p.ultima}</Text> : null}
        </View>
      </Pressable>
    )
  }, [c, elegido])
  const tarjeta = useCallback((filas: React.ReactNode) => (
    <View style={{ gap: space[2] }}>{filas}</View>
  ), [])
  const renderItem = useCallback(({ item }: { item: FilaProveedor[] }) => <FormContainer>{tarjeta(item.map(fila))}</FormContainer>, [tarjeta, fila])
  const dato = (k: string, v: string | null) => (
    <View accessible accessibilityLabel={`${k}: ${v ?? '—'}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[3], paddingVertical: space[1] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
        <Lock size={14} color={c.textSecondary} />
        <Text style={secundario}>{k}</Text>
      </View>
      <Text style={[typeScale.secundario, { color: c.text, flexShrink: 1, textAlign: 'right' }]}>{v ?? '—'}</Text>
    </View>
  )

  return (
    <View style={{ flex: 1 }}>
      {/* MC-22: la tarjeta de pasos se alinea con la columna del formulario (en tablet, 640 centrada). */}
      <View style={{ paddingHorizontal: space[4] }}>
        <FormContainer><PasosCompra paso={1} margen={0} /></FormContainer>
      </View>
      <FlatList
        {...LISTA_LARGA_PROPS}
        style={{ flex: 1 }}
        data={lista.length ? [lista] : []}
        keyExtractor={() => 'lista'}
        extraData={[elegido, condicion, franja, textoUltima, faltaElegido.length, puedeCompletar]}
        contentContainerStyle={{ padding: space[4], gap: space[3] }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <FormContainer style={{ gap: space[3] }}>
            <Text style={secundario}>Elegí el proveedor para ver sus condiciones.</Text>
            <Field limpiable label="Buscar proveedor" placeholder="Nombre, CUIT o código" value={busqueda} onChangeText={setBusqueda} autoCorrect={false} />
            {faltantes ? (
              <Notice tone="advertencia" title={`A ${faltantes.nombre} le falta ${faltantes.lista.join(' y ')}.`}>Completá las condiciones para poder comprarle.</Notice>
            ) : null}
            {error ? <Notice tone="peligro">{error}</Notice> : null}
            {recientes.length > 0 ? (
              <>
                <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>Recientes</Text>
                {tarjeta(recientes.map(fila))}
              </>
            ) : null}
            {lista.length > 0 ? <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>{buscando ? 'Resultados' : 'Proveedores'}</Text> : null}
          </FormContainer>
        }
        renderItem={renderItem}
        ListEmptyComponent={
          <FormContainer style={{ gap: space[2] }}>
            {q.isLoading ? <ActivityIndicator color={c.brand} />
              : q.isError ? (
                <>
                  <Notice tone="peligro">No se pudieron cargar los proveedores.</Notice>
                  <Button label="Reintentar" variant="secundario" onPress={() => { void q.refetch() }} />
                </>
              )
              : <Text style={[secundario, { textAlign: 'center' }]}>No hay proveedores con esa búsqueda.</Text>}
          </FormContainer>
        }
        ListFooterComponent={elegido ? (
          <FormContainer>
            {faltaElegido.length > 0 ? (
              <View style={{ gap: space[3] }}>
                <Notice tone="advertencia" title={`A ${ficha.data?.razonSocial ?? 'este proveedor'} le falta ${faltaElegido.join(' y ')}.`}>
                  {puedeCompletar ? 'Completá las condiciones para poder comprarle.' : 'Pedile a un administrador que lo complete.'}
                </Notice>
                {puedeCompletar && elegido ? <Button label="Completar condiciones" variant="secundario" onPress={() => completarCondiciones(elegido)} /> : null}
              </View>
            ) : (
              // TODO API: las condiciones editables no existen en el servidor; las condiciones van de solo lectura.
              <View style={{ gap: space[1], padding: space[5], borderRadius: radii.tarjetaGrande, backgroundColor: c.surface }}>
                <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>Condiciones del proveedor</Text>
                {dato('Plazo de pago', condicion)}
                {dato('Franja horaria', franja)}
                {puedeVerCompras ? dato('Última compra', conNumero) : null}
                <Text style={secundario}>Se cambian en la ficha del proveedor.</Text>
              </View>
            )}
          </FormContainer>
        ) : undefined}
      />
      <PieFijo>
        <FormContainer style={{ gap: space[2] }}>
          <Button size="lg" label="Continuar a productos" disabled={!elegido || faltaElegido.length > 0}
            onPress={() => { if (elegido) onElegir(elegido) }} />
          {elegido && faltaElegido.length > 0 ? <MotivoDeshabilitado>Completá las condiciones del proveedor para continuar.</MotivoDeshabilitado> : null}
        </FormContainer>
      </PieFijo>
    </View>
  )
}
