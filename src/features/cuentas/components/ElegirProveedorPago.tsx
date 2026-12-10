import React, { memo, useCallback, useState } from 'react'
import { FlashList } from '@shopify/flash-list'
import { Text, View } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import { space, typeScale, useColors } from '@/libs/theme'
import { Button, Notice, PieFijo, useColumnaDeFormulario } from '@/core/ui/fw'
import { BuscadorCartera } from '@/features/clientes/components/BuscadorCartera'
import { MOTIVO_SIN_PERMISO_DE_COBRO, MotivoDeshabilitado } from '@/core/ui/fw/MotivoDeshabilitado'
import { ErrorDeConsulta, esqueletoDeFilas } from '@/core/ui/estados'
import { Esqueletos, FILAS_CARGANDO } from '@/features/clientes/components/Esqueletos'
import { textoSinConexion } from '@/core/ui/fw/EstadoDePantalla'
import { conservaLoGuardado } from '@/core/api/errores'
import { useEnLinea } from '@/core/network/sinConexion'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { useProveedores } from '@/features/proveedores/hooks/useProveedores'
import { ProveedorCard } from '@/features/proveedores/components/ProveedorCard'

/** Por qué "Continuar" está apagado cuando todavía no se eligió proveedor. */
const MOTIVO_SIN_PROVEEDOR_ELEGIDO = 'Elegí un proveedor para continuar.'

interface Props {
  seleccionadoId: string | null
  onElegir: (socioId: string) => void
  onContinuar: () => void
  puedePagar: boolean
}

type ProveedorDeLista = ReturnType<typeof useProveedores>['proveedores'][number]

/** Fila memoizada: solo se repinta si cambia el proveedor, su posición o si pasa a estar elegido. */
const FilaProveedor = memo(function FilaProveedor({ proveedor, seleccionado, onElegir }: { proveedor: ProveedorDeLista; seleccionado: boolean; onElegir: (id: string) => void }) {
  return <ProveedorCard proveedor={proveedor} seleccionado={seleccionado} onPress={() => onElegir(proveedor.id)} />
})

/**
 * Paso 1 del pago a un proveedor (el lugar de `ElegirClienteCobro`): los proveedores activos buscados en el servidor
 * (nombre o CUIT), con la fila de la lista de Proveedores. Solo cuando se entra a pagar sin un proveedor elegido.
 */
export function ElegirProveedorPago({ seleccionadoId, onElegir, onContinuar, puedePagar }: Props) {
  const c = useColors()
  const columna = useColumnaDeFormulario()
  const [busqueda, setBusqueda] = useState('')
  const { proveedores, isLoading, error, refetch, cargarMas, dataUpdatedAt } = useProveedores(busqueda)
  // Sin red y sin nada guardado la consulta queda en pausa (sin error ni carga): eso es "sin conexión", no una lista vacía.
  const guardado = conservaLoGuardado(error, proveedores.length > 0)
  const sinConexion = !useEnLinea() && dataUpdatedAt === 0
  const buscando = busqueda.trim().length > 0
  const renderProveedor = useCallback(
    ({ item }: { item: (typeof proveedores)[number] }) => (
      <FilaProveedor proveedor={item} seleccionado={item.id === seleccionadoId} onElegir={onElegir} />
    ),
    [seleccionadoId, onElegir],
  )

  return (
    <View style={{ flex: 1 }}>
    <View testID="columna-proveedores" style={[{ flex: 1 }, columna]}>
      <FlashList
        style={{ flex: 1 }}
        data={proveedores}
        keyExtractor={item => item.id}
        keyboardShouldPersistTaps="handled"
        onEndReached={cargarMas}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={{ gap: space[2], paddingBottom: space[2] }}>
            <BuscadorCartera sobre="pantalla" etiqueta="Buscar proveedor" valor={busqueda} onCambio={setBusqueda} placeholder="Nombre o CUIT" />
            {error && proveedores.length > 0 ? (
              <View style={{ gap: space[2], paddingHorizontal: space[4] }}>
                <Notice tone={guardado ? 'advertencia' : 'peligro'}>
                  {guardado ? textoSinConexion(dataUpdatedAt || undefined) : mensajeDelServidor(error, 'No se pudieron cargar los proveedores.')}
                </Notice>
                <Button label="Reintentar" variant="secundario" onPress={() => { void refetch() }} />
              </View>
            ) : null}
          </View>
        }
        renderItem={renderProveedor}
        ListEmptyComponent={
          isLoading ? <View style={{ paddingHorizontal: space[4] }}><Esqueletos bloques={FILAS_CARGANDO} /></View> : error || sinConexion ? <ErrorDeConsulta error={error} sinConexion={sinConexion} titulo="No pudimos cargar los proveedores" onReintentar={() => { void refetch() }} /> : (
            <Text style={{ ...typeScale.secundario, color: c.textSecondary, paddingHorizontal: space[4] }}>
              {buscando ? 'Ningún proveedor coincide con la búsqueda.' : 'Todavía no hay proveedores.'}
            </Text>
          )
        }
      />
      <PieFijo>
        {!puedePagar ? <MotivoDeshabilitado>{MOTIVO_SIN_PERMISO_DE_COBRO}</MotivoDeshabilitado> : !seleccionadoId ? <MotivoDeshabilitado>{MOTIVO_SIN_PROVEEDOR_ELEGIDO}</MotivoDeshabilitado> : null}
        <Button size="lg" label="Continuar a qué pagás" iconoFinal={ChevronRight} disabled={!seleccionadoId || !puedePagar} onPress={onContinuar} />
      </PieFijo>
    </View>
    </View>
  )
}
