import React, { useCallback, useState } from 'react'
import { FlashList } from '@shopify/flash-list'
import { useFiltroPersistente } from '@/core/hooks/useFiltroPersistente'
import { RefreshControl, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { opcionDeRuta, useParametrosDeRuta } from '@/core/navigation/parametrosDeRuta'
import { ArrowLeftRight } from 'lucide-react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { useResponsive } from '@/libs/useResponsive'
import { Button, FiltroChip, Notice, Segmented, TopBar, TwoPane, useColumnaDeFormulario, useMenuLeading, useInsetInferior } from '@/core/ui/fw'
import { textoSinConexion } from '@/core/ui/fw/EstadoDePantalla'
import { conservaLoGuardado } from '@/core/api/errores'
import { MOTIVO_SIN_PERMISO_DE_TRANSFERENCIA, MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { usePermissions } from '@/core/auth/RequirePermission'
import { useCartera } from '@/features/clientes/hooks/useCartera'
import { FilaCliente } from '@/features/clientes/components/FilaCliente'
import { BuscadorCartera } from '@/features/clientes/components/BuscadorCartera'
import { textoMostrando } from '@/features/clientes/lib/cliente'
import { CuentaCorrienteCliente } from '@/features/cuentas/components/CuentaCorrienteCliente'
import { usePuedeTransferir } from '@/features/cuentas/lib/permiso'
import { RegistrarCobro } from '@/features/cuentas/components/RegistrarCobro'
import { DeudasAProveedores } from '@/features/cuentas/components/DeudasAProveedores'
import { useDeudasResumen } from '@/features/cuentas/api/queries'
import { ResumenDeCuentas } from '@/features/cuentas/components/ResumenDeCuentas'
import { EstadoDeConsulta, FILAS_CARGANDO } from '@/core/ui/estados'
import { DeudoresClientes } from '@/features/deudores/components/DeudoresClientes'
import { ConAccesosRapidos } from '@/src/components/layout/AccesosRapidos'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useRefrescarAlEnfocar } from '@/core/hooks/useRefrescarAlEnfocar'

type LadoDeCuentas = 'medeben' | 'deudores' | 'debo'

/** Sin MOD_PAGOS:Read el servidor no deja ver las deudas con proveedores (`GET /deudas/proveedores`). */
export const AVISO_DEBO_SIN_PERMISO = 'Tu usuario no puede ver lo que se les debe a los proveedores.'

/** Desde este ancho "Transferir" lleva el texto junto al ícono (propuesta "Finanzas como venta", frame 1, como v2). */
const ANCHO_TRANSFERIR_CON_TEXTO = 600

/**
 * Cuentas (láminas cuentas-lista CuentaCorriente y TabCuentaCorriente; propuesta "Finanzas como venta", frames 1 a 7):
 * la cartera por dirección de entrega; tocar un cliente abre su cuenta (en tablet horizontal, en el panel de la derecha).
 */
function CuentasCorrientesScreen() {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const router = useRouter()
  const menu = useMenuLeading()
  const { isTabletLandscape, width } = useResponsive()
  const columna = useColumnaDeFormulario()
  // Tesorería > "Cargar un cheque" llega con `cobrar=cheque`: elegir el cliente abre su cobro con el medio Cheque.
  const { cobrar } = useParametrosDeRuta({ cobrar: opcionDeRuta(['cheque']) })
  const cargandoCheque = cobrar === 'cheque'
  const [busqueda, setBusqueda] = useFiltroPersistente('cuentas.busqueda', '')
  const [abierto, setAbierto] = useState<string | null>(null)
  // TM9: en tablet horizontal el cobro se abre en el mismo panel, sin salir de la lista.
  const [cobrando, setCobrando] = useState(false)
  const [soloVencidas, setSoloVencidas] = useFiltroPersistente('cuentas.soloVencidas', false)
  const [ladoElegido, setLado] = useFiltroPersistente<LadoDeCuentas>('cuentas.lado', 'medeben')
  const { canRead } = usePermissions()
  // MOD_PAGOS:Read abre las deudas (GET /deudas/*): sin él, Deudores no se ofrece y Debo explica por qué.
  const puedeVerDeudas = canRead('MOD_PAGOS')
  const lado: LadoDeCuentas = ladoElegido === 'deudores' && !puedeVerDeudas ? 'medeben' : ladoElegido
  const resumenDeudas = useDeudasResumen(puedeVerDeudas)
  const puedeTransferir = usePuedeTransferir()
  // "Me deben" lista solo los clientes activos con deuda (el servidor filtra antes de paginar). Al cargar un
  // cheque se elige de toda la cartera: un cliente sin deuda también puede dejar un cheque a cuenta.
  const { clientes, totalCount, saldoTotal, isLoading, isRefetching, error, dataUpdatedAt, refetch, cargarMas } = useCartera(
    busqueda,
    { conDeudaVencida: soloVencidas, conDeuda: !cargandoCheque },
  )
  const hayDatos = clientes.length > 0
  const guardado = conservaLoGuardado(error, hayDatos)

  const abrir = useCallback((id: string) => {
    if (isTabletLandscape) { setAbierto(id); setCobrando(cargandoCheque) }
    else if (cargandoCheque) router.push({ pathname: '/(tabs)/cuentas/cobro', params: { socioId: id, medio: 'cheque' } })
    else router.push({ pathname: '/(tabs)/cuentas/[id]', params: { id } })
  }, [isTabletLandscape, cargandoCheque, router])
  const ultimoIndice = clientes.length - 1
  const renderCliente = useCallback(({ item, index }: { item: (typeof clientes)[number]; index: number }) => (
    // Las filas van en una tarjeta, con la fila aprobada de Clientes (frame 1).
    <FilaCliente
      variante="cartera"
      primera={index === 0}
      ultima={index === ultimoIndice}
      chevron
      conAntiguedad
      cliente={item}
      seleccionado={isTabletLandscape && item.id === abierto}
      onAbrir={abrir}
    />
  ), [ultimoIndice, isTabletLandscape, abierto, abrir])

  const lista = (
    <View style={{ flex: 1 }}>
      {totalCount !== undefined ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ ...typeScale.secundario, color: c.text, paddingHorizontal: space[4], paddingTop: space[3] }}
        >
          {textoMostrando(clientes.length, totalCount)}
        </Text>
      ) : null}
      {error && hayDatos ? (
        <View style={{ padding: space[4] }}>
          {guardado ? (
            <Notice tone="advertencia">{textoSinConexion(dataUpdatedAt || undefined)}</Notice>
          ) : (
            <Notice tone="peligro">{mensajeDelServidor(error, 'No se pudo cargar la cartera.')}</Notice>
          )}
        </View>
      ) : null}
      <FlashList
        data={clientes}
        keyExtractor={item => item.id}
        renderItem={renderCliente}
        contentContainerStyle={{ paddingTop: space[3], paddingBottom: space[6] + insetInferior }}
        onEndReached={cargarMas}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch() }} tintColor={c.brandInk} />}
        ListEmptyComponent={
          <EstadoDeConsulta
            cargando={isLoading}
            esqueleto={FILAS_CARGANDO}
            error={error}
            tituloError="No pudimos cargar los clientes"
            textoError={mensajeDelServidor(error, 'No se pudo cargar la cartera.')}
            onReintentar={() => void refetch()}
            vacio
            tituloVacio={
              busqueda.trim()
                ? 'Ningún cliente coincide con la búsqueda.'
                : cargandoCheque ? 'Todavía no hay clientes en tu cartera.' : 'Ningún cliente te debe.'
            }
          />
        }
      />
    </View>
  )

  // MP-29 (P17 A): en tablet horizontal el encabezado va dentro de la columna de la lista; el detalle toma todo el alto.
  const encabezado = (
    <>
      <ResumenDeCuentas saldoTotal={saldoTotal} clientesConDeuda={resumenDeudas.data?.clientesConDeuda} cargando={isLoading} />
      <BuscadorCartera sobre="pantalla" grande valor={busqueda} onCambio={setBusqueda} />
      <View style={{ flexDirection: 'row', paddingHorizontal: space[4], paddingBottom: space[1] }}>
        <FiltroChip label="Con deuda vencida" activo={soloVencidas} onPress={() => setSoloVencidas(v => !v)} />
      </View>
    </>
  )

  const selectorDeLado = (
    <View style={{ paddingHorizontal: space[4], paddingTop: space[3] }}>
      <Segmented
        options={[
          { value: 'medeben', label: totalCount !== undefined ? `Me deben · ${totalCount}` : 'Me deben' },
          ...(puedeVerDeudas ? [{ value: 'deudores' as const, label: 'Deudas' }] : []),
          { value: 'debo', label: 'Debo' },
        ]}
        value={lado}
        onChange={setLado}
        accessibilityLabel="Lado de las cuentas"
      />
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar
        title="Cuentas"
        leading={menu}
        actions={[{ icon: ArrowLeftRight, accessibilityLabel: 'Transferir', label: width >= ANCHO_TRANSFERIR_CON_TEXTO ? 'Transferir' : undefined, disabled: !puedeTransferir, onPress: () => router.push('/(tabs)/tesoreria/transferencia') }]}
      />
      {!puedeTransferir ? (
        <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>
          <MotivoDeshabilitado>{MOTIVO_SIN_PERMISO_DE_TRANSFERENCIA}</MotivoDeshabilitado>
        </View>
      ) : null}
      {cargandoCheque ? (
        <View style={{ paddingHorizontal: space[4], paddingTop: space[3] }}>
          <Notice tone="info">Elegí el cliente que te dio el cheque.</Notice>
        </View>
      ) : null}
      {/* P17 A: en tablet "Deudas" y "Debo" son listas de una columna: selector y lista comparten la columna de 640. */}
      <View testID="columna-lado-cuentas" style={[{ flex: 1 }, lado === 'medeben' ? null : columna]}>
        {isTabletLandscape && lado === 'medeben' ? null : selectorDeLado}
        {lado === 'deudores' ? (
          <DeudoresClientes onAbrir={id => router.push({ pathname: '/(tabs)/cuentas/[id]', params: { id } })} />
        ) : lado === 'debo' ? (
          puedeVerDeudas ? (
            <DeudasAProveedores onPagar={socioId => router.push({ pathname: '/(tabs)/tesoreria/pagos/pagar', params: { socioId } })} />
          ) : (
            <View style={{ padding: space[4] }}>
              <Notice tone="info">{AVISO_DEBO_SIN_PERMISO}</Notice>
            </View>
          )
        ) : (
          <>
            {isTabletLandscape ? null : encabezado}
            <TwoPane
              list={isTabletLandscape ? <View style={{ flex: 1 }}>{selectorDeLado}{encabezado}{lista}</View> : lista}
              detail={
                isTabletLandscape && abierto ? (
                  cobrando ? (
                    <View style={{ flex: 1 }}>
                      <View style={{ padding: space[4], paddingBottom: 0, alignItems: 'flex-start' }}>
                        <Button label="Volver a la cuenta" variant="secundario" onPress={() => setCobrando(false)} />
                      </View>
                      <RegistrarCobro key={abierto} socioId={abierto} medioInicial={cargandoCheque ? 'cheque' : undefined} onVolver={() => setCobrando(false)} />
                    </View>
                  ) : (
                    <CuentaCorrienteCliente key={abierto} socioId={abierto} onRegistrarCobro={() => setCobrando(true)} />
                  )
                ) : null
              }
              emptyDetail={
                <Text style={{ ...typeScale.cuerpo, color: c.textSecondary, textAlign: 'center', marginTop: space[12] }}>
                  Elegí un cliente para ver su cuenta.
                </Text>
              }
            />
          </>
        )}
      </View>
    </View>
  )
}

export default function CuentasCorrientesScreenConBarra() {
  useRefrescarAlEnfocar()
  return (
    <ConAccesosRapidos activa="cobros">
      <CuentasCorrientesScreen />
    </ConAccesosRapidos>
  )
}
