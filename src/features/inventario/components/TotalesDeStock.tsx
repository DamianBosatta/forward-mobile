import React from 'react'
import { Text, View } from 'react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { conservaLoGuardado } from '@/core/api/errores'
import { Notice, formatImporte, useColumnaDeFormulario } from '@/core/ui/fw'
import { textoSinConexion } from '@/core/ui/fw/EstadoDePantalla'
import { mostrarNumero } from '@/core/utils/numero'
import type { StockResumen } from '../hooks/useStockPorDeposito'
import { useValorDelStockACosto } from '../hooks/useConsultasDeStock'

export type VistaDeStock = 'tarjetas' | 'lista'

function Total({ label, valor, protagonista = false }: { label: string; valor: string; protagonista?: boolean }) {
  const c = useColors()
  return (
    <View accessible accessibilityLabel={`${label}: ${valor}`} style={{ flex: 1, minWidth: 0, minHeight: 112, justifyContent: 'space-between', backgroundColor: protagonista ? c.lime : c.surface, borderRadius: radii.tile, padding: space[4], gap: space[1] }}>
      <Text numberOfLines={1} style={[typeScale.cuerpoDestacado, { color: protagonista ? c.ink : c.textSecondary }]}>{label}</Text>
      <Text style={[typeScale.numeroProtagonista, importe, { color: protagonista ? c.ink : c.text }]}>{valor}</Text>
    </View>
  )
}

/** "Valor del stock a costo" del depósito que se mira (web KpiValorCosto): cargando "…", con error "—". Sin respuesta, lo último guardado. */
function ValorACosto({ depositoId, avisado }: { depositoId: string; avisado: boolean }) {
  const { data, isError, error, dataUpdatedAt } = useValorDelStockACosto(depositoId, true)
  const guardado = conservaLoGuardado(error, !!data)
  const total = data?.total?.valorCosto
  return (
    <>
      {guardado && !avisado ? <Notice tone="advertencia">{textoSinConexion(dataUpdatedAt)}</Notice> : null}
      <Total label="Valor del stock a costo" valor={isError && !guardado ? '—' : total == null ? '…' : formatImporte(total, { centavos: false })} />
    </>
  )
}

interface Props {
  resumen: StockResumen | undefined
  conError: boolean
  /** Cuándo se guardaron los totales que se muestran, si el último pedido no tuvo respuesta. */
  guardadoA?: number
  /** La lista de abajo ya dice que muestra lo guardado: no se repite acá. */
  avisado?: boolean
  vista: VistaDeStock
  /** Con CAP_VER_COSTOS (lo decide el contenedor por capacidad): el valor a costo del depósito elegido. */
  valorCosto: { depositoId: string } | null
}

/**
 * Totales del servidor (web StockResumenKpis), con los mismos filtros que la lista: cuentan la base entera, no la
 * página. Tarjetas: Artículos y En alerta. Lista: Artículos, Con stock, Sin stock y En alerta, más "Valor del stock a
 * costo" solo con el permiso de ver costos. Un conteo que el servidor manda null no se dibuja (un 0 diría "no hay
 * ninguno"); si el resumen falla se avisa, porque mostrar ceros sería un dato falso.
 */
export function TotalesDeStock({ resumen, conError, guardadoA, avisado = false, vista, valorCosto }: Props) {
  const c = useColors()
  // P17 A / MD-20: en tablet los totales van en la columna de FORM_MAX_WIDTH, pegada al borde izquierdo como el buscador y la grilla
  // (MV-12: centrada quedaba desalineada de ellos); en teléfono no cambia.
  const columna = useColumnaDeFormulario()
  const alineada = columna ? { ...columna, alignSelf: 'flex-start' as const } : null
  if (conError) {
    return (
      <Text accessibilityRole="alert" style={[typeScale.secundario, { color: c.chip.anulado.text, paddingHorizontal: space[4], paddingTop: space[3] }]}>
        No se pudieron cargar los totales del inventario.
      </Text>
    )
  }
  if (!resumen) return <View testID="totales-cargando" style={{ height: 72, marginHorizontal: space[4], marginTop: space[3], borderRadius: radii.tile, backgroundColor: c.surfaceAlt }} />

  const { articulos, conStock, sinStock, enAlerta } = resumen.totales
  const lista = vista === 'lista'
  const totales: { label: string; valor: number }[] = [{ label: 'Artículos', valor: articulos }]
  if (lista && conStock != null) totales.push({ label: 'Con stock', valor: conStock })
  if (lista && sinStock != null) totales.push({ label: 'Sin stock', valor: sinStock })
  if (enAlerta != null) totales.push({ label: 'En alerta', valor: enAlerta })
  const filas: (typeof totales)[] = []
  for (let i = 0; i < totales.length; i += 2) filas.push(totales.slice(i, i + 2))

  return (
    <View testID="totales-de-stock" style={[{ gap: space[2], paddingHorizontal: space[4], paddingTop: space[3] }, alineada]}>
      {guardadoA && !avisado ? <Notice tone="advertencia">{textoSinConexion(guardadoA)}</Notice> : null}
      {filas.map((fila) => (
        <View key={fila[0].label} style={{ flexDirection: 'row', gap: space[2] }}>
          {fila.map((t) => <Total key={t.label} label={t.label} valor={mostrarNumero(t.valor)} protagonista={t.label === 'Artículos'} />)}
        </View>
      ))}
      {lista && valorCosto ? <ValorACosto depositoId={valorCosto.depositoId} avisado={avisado || !!guardadoA} /> : null}
    </View>
  )
}
