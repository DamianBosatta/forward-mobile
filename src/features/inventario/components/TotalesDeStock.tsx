import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { importe, marcaDePastilla, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { conservaLoGuardado } from '@/core/api/errores'
import { MontoProtagonista, formatImporte, useColumnaDeFormulario } from '@/core/ui/fw'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { mostrarNumero } from '@/core/utils/numero'
import type { StockResumen } from '../hooks/useStockPorDeposito'
import { useValorDelStockACosto } from '../hooks/useConsultasDeStock'
import type { EstadoStock, FiltrosDeStock } from '../lib/stock-presentacion'
import { enPausaSinDatos } from '@/core/network/sinConexion'

export type VistaDeStock = 'tarjetas' | 'lista'

function Total({ label, valor }: { label: string; valor: string }) {
  const c = useColors()
  return (
    <View accessible accessibilityLabel={`${label}: ${valor}`} style={{ flex: 1, minWidth: 0, minHeight: 112, justifyContent: 'space-between', backgroundColor: c.surface, borderRadius: radii.tarjetaPlana, padding: space[4], gap: space[1] }}>
      <Text numberOfLines={1} style={[typeScale.cuerpoDestacado, { color: c.textSecondary }]}>{label}</Text>
      <MontoProtagonista color={c.text}>{valor}</MontoProtagonista>
    </View>
  )
}

/** Un contador que filtra al tocarlo (maqueta aprobada de Stock): número chico arriba, etiqueta abajo, 44 pt como mínimo. */
function Contador({ label, valor, color, activo, onPress }: { label: string; valor: number; color?: string; activo: boolean; onPress: () => void }) {
  const c = useColors()
  const numero = mostrarNumero(valor)
  const marca = marcaDePastilla(c, activo)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${numero}`}
      accessibilityState={{ selected: activo }}
      onPress={onPress}
      android_ripple={{ color: c.border }}
      style={{ flex: 1, minWidth: 0, minHeight: 64, justifyContent: 'center', paddingHorizontal: space[3], paddingVertical: space[2], borderRadius: radii.pastilla, ...marca.caja }}
    >
      <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.titulo, importe, { color: activo ? marca.texto : (color ?? marca.texto) }]}>{numero}</Text>
      <Text numberOfLines={1} style={[typeScale.detalleCompacto, { color: activo ? marca.texto : c.textSecondary }]}>{label}</Text>
    </Pressable>
  )
}

/** Cada contador del teléfono y el estado que filtra (`null` = todos). */
const CONTADORES: { label: string; estado: EstadoStock | null; clave: 'articulos' | 'enAlerta' | 'sinStock' }[] = [
  { label: 'productos', estado: null, clave: 'articulos' },
  { label: 'bajo mínimo', estado: 'EnAlerta', clave: 'enAlerta' },
  { label: 'sin stock', estado: 'SinStock', clave: 'sinStock' },
]

/** "Valor del stock a costo" del depósito que se mira (web KpiValorCosto): cargando "…", con error "—". Sin respuesta, lo último guardado. */
function ValorACosto({ depositoId, avisado }: { depositoId: string; avisado: boolean }) {
  const { data, isError, error, dataUpdatedAt, fetchStatus } = useValorDelStockACosto(depositoId, true)
  const guardado = conservaLoGuardado(error, !!data)
  const total = data?.total?.valorCosto
  return (
    <>
      {guardado && !avisado ? <AvisoGuardado guardadoA={dataUpdatedAt} /> : null}
      <Total label="Valor del stock a costo" valor={(isError && !guardado) || enPausaSinDatos({ data, fetchStatus }) ? '—' : total == null ? '…' : formatImporte(total, { centavos: false })} />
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
  /** Teléfono: tres contadores (productos, bajo mínimo, sin stock) que filtran al tocarlos, en vez de las tarjetas grandes. */
  contadores?: { filtros: FiltrosDeStock; onCambiar: (f: FiltrosDeStock) => void }
  /** Con CAP_VER_COSTOS (lo decide el contenedor por capacidad): el valor a costo del depósito elegido. */
  valorCosto: { depositoId: string } | null
}

/**
 * Totales del servidor (web StockResumenKpis), con los mismos filtros que la lista: cuentan la base entera, no la
 * página. Tarjetas: Artículos y En alerta. Lista: Artículos, Con stock, Sin stock y En alerta, más "Valor del stock a
 * costo" solo con el permiso de ver costos. Un conteo que el servidor manda null no se dibuja (un 0 diría "no hay
 * ninguno"); si el resumen falla se avisa, porque mostrar ceros sería un dato falso.
 */
export function TotalesDeStock({ resumen, conError, guardadoA, avisado = false, vista, valorCosto, contadores }: Props) {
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
  if (contadores) {
    const valores = { articulos, enAlerta, sinStock }
    const elegido = contadores.filtros.estados.length === 1 ? contadores.filtros.estados[0] : contadores.filtros.estados.length === 0 ? null : undefined
    return (
      <View testID="totales-de-stock" style={{ gap: space[2], paddingHorizontal: space[4], paddingTop: space[3] }}>
        {guardadoA && !avisado ? <AvisoGuardado guardadoA={guardadoA} /> : null}
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          {CONTADORES.map(({ label, estado, clave }) => {
            const valor = valores[clave]
            // Un conteo que el servidor manda null no se dibuja: un 0 diría "no hay ninguno".
            if (valor == null) return null
            const color = clave === 'enAlerta' ? c.chip.porAutorizar.text : clave === 'sinStock' ? c.danger : undefined
            return (
              <Contador
                key={label}
                label={label}
                valor={valor}
                color={color}
                activo={elegido === estado}
                onPress={() => contadores.onCambiar({ ...contadores.filtros, estados: estado && elegido !== estado ? [estado] : [] })}
              />
            )
          })}
        </View>
        {vista === 'lista' && valorCosto ? <ValorACosto depositoId={valorCosto.depositoId} avisado={avisado || !!guardadoA} /> : null}
      </View>
    )
  }
  const lista = vista === 'lista'
  const totales: { label: string; valor: number }[] = [{ label: 'Artículos', valor: articulos }]
  if (lista && conStock != null) totales.push({ label: 'Con stock', valor: conStock })
  if (lista && sinStock != null) totales.push({ label: 'Sin stock', valor: sinStock })
  if (enAlerta != null) totales.push({ label: 'En alerta', valor: enAlerta })
  const filas: (typeof totales)[] = []
  for (let i = 0; i < totales.length; i += 2) filas.push(totales.slice(i, i + 2))

  return (
    <View testID="totales-de-stock" style={[{ gap: space[2], paddingHorizontal: space[4], paddingTop: space[3] }, alineada]}>
      {guardadoA && !avisado ? <AvisoGuardado guardadoA={guardadoA} /> : null}
      {filas.map((fila) => (
        <View key={fila[0].label} style={{ flexDirection: 'row', gap: space[2] }}>
          {fila.map((t) => <Total key={t.label} label={t.label} valor={mostrarNumero(t.valor)} />)}
        </View>
      ))}
      {lista && valorCosto ? <ValorACosto depositoId={valorCosto.depositoId} avisado={avisado || !!guardadoA} /> : null}
    </View>
  )
}
