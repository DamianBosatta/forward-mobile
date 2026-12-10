import React, { memo, useCallback, useMemo, useState } from 'react'
import { FlashList } from '@shopify/flash-list'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { FileText } from 'lucide-react-native'
import { importe, space, typeScale, useColors } from '@/libs/theme'
import { AvisoPagadoAlChofer, BottomSheet, Button, FilaDeSocio, FiltroChip, Notice, formatImporte, useInsetInferior } from '@/core/ui/fw'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { ErrorDeConsulta, esqueletoDeFilas } from '@/core/ui/estados'
import { conservaLoGuardado, esFallaDeRed } from '@/core/api/errores'
import { usePermissions } from '@/core/auth/RequirePermission'
import { useVendedores } from '@/libs/api-client/ventas'
import { direccionDeEntrega } from '@/features/clientes/lib/cliente'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { BuscadorCartera } from '@/features/clientes/components/BuscadorCartera'
import { Esqueletos, FILAS_CARGANDO } from '@/features/clientes/components/Esqueletos'
import { useValorDiferido } from '@/features/clientes/hooks/useCartera'
import { ChipAntiguedadDeuda } from '@/features/cuentas/components/ChipAntiguedadDeuda'
import { chipAntiguedadDeuda } from '@/features/cuentas/lib/antiguedadDeuda'
import { useSinConexionSinDatos } from '@/core/network/sinConexion'
import { useDeudores, type Deudor } from '../api/queries'
import { usePuedeExportarEstadoDeCuenta } from '../lib/permiso'
import { HojaEstadoDeCuenta } from './HojaEstadoDeCuenta'

type Vendedor = { id: string; nombre: string }

/**
 * Vista "Deudores" de Cuentas (S2, como la pestaña Deudas de la web): los clientes que deben, de mayor a menor deuda,
 * con su vendedor, buscador y filtro por vendedor (las opciones de `/ventas/vendedores`, que pide MOD_VENTAS:Read; un
 * vendedor ya ve solo sus clientes porque el servidor acota). Cada fila abre la cuenta del cliente y, con permiso del
 * export, lleva "Estado de cuenta" en PDF o Excel para compartir. Pedirla solo con MOD_PAGOS:Read.
 */
export function DeudoresClientes({ onAbrir }: { onAbrir: (socioId: string) => void }) {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const { canRead } = usePermissions()
  const veVendedores = canRead('MOD_VENTAS')
  const puedeExportar = usePuedeExportarEstadoDeCuenta()
  const [busqueda, setBusqueda] = useState('')
  const [vendedor, setVendedor] = useState<Vendedor | null>(null)
  const [eligiendoVendedor, setEligiendoVendedor] = useState(false)
  const [archivoDe, setArchivoDe] = useState<{ id: string; razonSocial: string } | null>(null)
  const texto = useValorDiferido(busqueda.trim())
  const q = useDeudores({ vendedorId: vendedor?.id, busqueda: texto || undefined }, true)
  const vendedores = useVendedores(veVendedores)
  const pausada = useSinConexionSinDatos(q)

  const filas = useMemo(() => (q.data?.pages ?? []).flatMap(p => p?.pagina?.items ?? []), [q.data])
  const primera = q.data?.pages?.[0]
  const total = primera?.deudaTotal
  const cantidad = primera?.pagina?.totalCount
  const sinRed = esFallaDeRed(q.error)
  const guardado = conservaLoGuardado(q.error, filas.length > 0)
  const conFiltro = !!vendedor || !!texto
  const pedirArchivo = useCallback((d: Deudor) => setArchivoDe({ id: d.socioId, razonSocial: d.razonSocial }), [])
  const renderDeudor = useCallback(
    ({ item }: { item: Deudor }) => <FilaDeDeudor deudor={item} conArchivo={puedeExportar} onAbrir={onAbrir} onEstadoDeCuenta={pedirArchivo} />,
    [puedeExportar, onAbrir, pedirArchivo],
  )

  return (
    <View style={{ flex: 1 }}>
      <BuscadorCartera sobre="pantalla" grande etiqueta="Buscar deudor" placeholder="Buscar razón social, fantasía o CUIT" valor={busqueda} onCambio={setBusqueda} />
      {veVendedores ? (
        <View style={{ flexDirection: 'row', paddingHorizontal: space[4], paddingBottom: space[1] }}>
          <FiltroChip label={`Vendedor: ${vendedor?.nombre ?? 'Todos'}`} activo={!!vendedor} onPress={() => setEligiendoVendedor(true)} />
        </View>
      ) : null}
      {total !== undefined && cantidad !== undefined ? (
        <Text accessibilityLiveRegion="polite" style={{ ...typeScale.secundario, color: c.text, paddingHorizontal: space[4], paddingTop: space[2] }}>
          {`${cantidad} ${cantidad === 1 ? 'cliente debe' : 'clientes deben'} `}
          <Text style={importe}>{formatImporte(total)}</Text>
        </Text>
      ) : null}
      {q.error && filas.length > 0 ? (
        <View style={{ padding: space[4] }}>
          {guardado ? (
            <AvisoGuardado guardadoA={q.dataUpdatedAt || undefined} />
          ) : (
            <Notice tone="peligro">{mensajeDelServidor(q.error, 'No se pudieron cargar los deudores.')}</Notice>
          )}
        </View>
      ) : null}
      <FlashList
        testID="lista-deudores"
        data={filas}
        keyExtractor={item => item.socioId}
        renderItem={renderDeudor}
        contentContainerStyle={{ paddingTop: space[3], paddingBottom: space[6] + insetInferior }}
        onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage() }}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { void q.refetch() }} tintColor={c.brandInk} />}
        ListEmptyComponent={
          pausada || (q.error && sinRed) ? (
            <EstadoDePantalla tipo="sinConexion" titulo="No pudimos cargar los deudores" accion={{ label: 'Reintentar', onPress: () => void q.refetch() }} />
          ) : q.isLoading ? (
            <View style={{ paddingHorizontal: space[4] }}>
              <Esqueletos bloques={FILAS_CARGANDO} />
            </View>
          ) : q.error ? (
            <ErrorDeConsulta error={q.error} titulo="No pudimos cargar los deudores" onReintentar={() => void q.refetch()} />
          ) : (
            <EstadoDePantalla
              tipo="vacio"
              titulo={conFiltro ? 'No encontramos clientes con saldo pendiente para ese filtro.' : 'No hay clientes con saldo pendiente.'}
            />
          )
        }
      />
      {veVendedores ? (
        <ElegirVendedor
          visible={eligiendoVendedor}
          vendedores={vendedores.data ?? []}
          cargando={vendedores.isLoading}
          error={vendedores.isError}
          elegido={vendedor}
          onElegir={(v) => { setVendedor(v); setEligiendoVendedor(false) }}
          onClose={() => setEligiendoVendedor(false)}
        />
      ) : null}
      <HojaEstadoDeCuenta socio={archivoDe} onClose={() => setArchivoDe(null)} />
    </View>
  )
}

/** Un deudor por fila: dirección y "Debe" con el monto, razón social y vendedor, chip de antigüedad (el CUIT queda en la ficha); el archivo como acción de 44 pt. */
const FilaDeDeudor = memo(function FilaDeDeudor({ deudor, conArchivo, onAbrir: abrir, onEstadoDeCuenta: pedir }: { deudor: Deudor; conArchivo: boolean; onAbrir: (socioId: string) => void; onEstadoDeCuenta: (d: Deudor) => void }) {
  const onAbrir = deudor.puedeVerCuentaCorriente ? () => abrir(deudor.socioId) : undefined
  const onEstadoDeCuenta = conArchivo && deudor.puedeVerCuentaCorriente ? () => pedir(deudor) : undefined
  const c = useColors()
  const monto = formatImporte(deudor.saldoDeuda, { moneda: deudor.moneda })
  const vendedor = deudor.vendedorNombre ?? 'Sin vendedor'
  // MC-4: la dirección identifica al cliente; sin ella, "Sin dirección cargada" y el nombre queda en la línea de abajo.
  const direccion = direccionDeEntrega(deudor)
  const antiguedad = chipAntiguedadDeuda(deudor.diasDeudaMasVieja)?.texto
  return (
    <FilaDeSocio
      titulo={direccion}
      lineasTitulo={2}
      derecha={
        // MC-4: "Debe" sobre el importe, como en la tarjeta de cliente (MP-1).
        <View testID="saldo-deudor" style={{ alignItems: 'flex-end' }}>
          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>Debe</Text>
          <Text style={[typeScale.cuerpoDestacado, importe, { color: c.text }]}>{monto}</Text>
        </View>
      }
      linea2={[deudor.razonSocial, vendedor].join(' · ')}
      extra={<><ChipAntiguedadDeuda dias={deudor.diasDeudaMasVieja} /><AvisoPagadoAlChofer monto={deudor.pagadoAlChoferSinRendir} compacto /></>}
      accion={onEstadoDeCuenta ? { icono: FileText, label: `Estado de cuenta de ${deudor.razonSocial}`, hint: 'PDF o Excel para compartir', onPress: onEstadoDeCuenta } : undefined}
      accessibilityLabel={[`${direccion}, ${deudor.razonSocial}, debe ${monto}`, vendedor, antiguedad].filter(Boolean).join(', ')}
      onPress={onAbrir}
      chevron={!!onAbrir}
    />
  )
})

interface ElegirVendedorProps {
  visible: boolean
  vendedores: Vendedor[]
  cargando: boolean
  error: boolean
  elegido: Vendedor | null
  onElegir: (v: Vendedor | null) => void
  onClose: () => void
}

/** Hoja con los vendedores como opciones de 44 pt ("Todos" primero). */
function ElegirVendedor({ visible, vendedores, cargando, error, elegido, onElegir, onClose }: ElegirVendedorProps) {
  const c = useColors()
  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel="Filtrar por vendedor">
      <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>Vendedor</Text>
      <ScrollView style={{ maxHeight: 420 }}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Vendedor" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          <FiltroChip rol="radio" label="Todos" activo={elegido === null} onPress={() => onElegir(null)} />
          {vendedores.map(v => (
            <FiltroChip key={v.id} rol="radio" label={v.nombre} activo={elegido?.id === v.id} onPress={() => onElegir(v)} />
          ))}
        </View>
      </ScrollView>
      {cargando ? <Esqueletos bloques={esqueletoDeFilas(2, 44)} /> : null}
      {error ? <Notice tone="peligro">No se pudo cargar la lista de vendedores.</Notice> : null}
      <Button label="Listo" variant="secundario" onPress={onClose} />
    </BottomSheet>
  )
}
