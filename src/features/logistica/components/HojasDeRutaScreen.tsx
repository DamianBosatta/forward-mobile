import React, { memo, useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ChevronRight } from 'lucide-react-native'
import { importe, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { conservaLoGuardado } from '@/core/api/errores'
import { useSinConexionSinDatos } from '@/core/network/sinConexion'
import { ErrorDeConsulta } from '@/core/ui/estados'
import { CHIP_DE_TONO, Entrada, StatusChip, TopBar, useColumnaDeFormulario, useMenuLeading } from '@/core/ui/fw'
import { PressableFx } from '@/core/ui/fw/PressableFx'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { LISTA_LARGA_PROPS } from '@/core/ui/listaLargaProps'
import { FiltroChip } from '@/core/ui/fw/FiltroChip'
import { fechaCorta } from '@/core/utils/fecha'
import { useHojasDeRuta } from '@/libs/api-client/logistica'
import type { HojaRutaListItemDto } from '@/libs/api-client/types'
import { ESTADO_HOJA_RUTA, resolverEstadoHojaRuta } from '@/libs/reglas/estados'

/** Filtros de la lista; el primero es el que cuenta el cuadro "Rutas activas" de Inicio. */
const FILTROS = [
  { clave: 'enCurso', label: 'En curso', estado: ESTADO_HOJA_RUTA.EnCurso.valor, vacio: 'No hay hojas de ruta en curso.' },
  { clave: 'programada', label: 'Programadas', estado: ESTADO_HOJA_RUTA.Programada.valor, vacio: 'No hay hojas de ruta programadas.' },
  { clave: 'finalizada', label: 'Finalizadas', estado: ESTADO_HOJA_RUTA.Finalizada.valor, vacio: 'No hay hojas de ruta finalizadas.' },
] as const

const entregas = (n: number) => `${n} ${n === 1 ? 'entrega' : 'entregas'}`

/** Bloque de cantidad de la fila: neutro, porque es una cantidad y no un estado. */
function BloqueEntregas({ cantidad }: { cantidad: number }) {
  const c = useColors()
  return (
    <View accessible={false} testID="bloque-entregas" style={{ width: 76, height: 60, paddingHorizontal: space[1], borderRadius: radii.cantidad, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
      <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.titulo, importe, { color: c.text }]}>{cantidad}</Text>
      <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.etiquetaChip, { color: c.textSecondary }]}>{cantidad === 1 ? 'entrega' : 'entregas'}</Text>
    </View>
  )
}

/** Fila con su propia tarjeta neutra de línea fina; que la hoja esté finalizada lo dice su chip de estado. */
const FilaDeHoja = memo(function FilaDeHoja({ hoja, indice, onAbrir }: { hoja: HojaRutaListItemDto; indice: number; onAbrir: (id: string) => void }) {
  const c = useColors()
  const estado = resolverEstadoHojaRuta(hoja.estado)
  const etiqueta = estado ? (estado.nombre === 'EnCurso' ? 'En curso' : estado.info.etiqueta) : null
  return (
    <Entrada tipo="fila" indice={indice} style={{ marginBottom: space[2] }}>
      <PressableFx
        accessibilityRole="button"
        accessibilityLabel={`Hoja ${hoja.codigo}, ${hoja.choferNombre}, ${hoja.vehiculoPatente}, ${entregas(hoja.cantidadParadas)}`}
        onPress={() => onAbrir(hoja.id)}
        android_ripple={{ color: c.surfaceAlt }}
        style={{ minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingLeft: space[3], paddingRight: space[4], overflow: 'hidden', borderRadius: radii.tarjetaPlana, backgroundColor: c.surface }}
      >
        <BloqueEntregas cantidad={hoja.cantidadParadas} />
        <View style={{ flex: 1, minWidth: 0, gap: space[1] }}>
          <Text style={[typeScale.secundario, { color: c.textSecondary }]} numberOfLines={1}>{[hoja.codigo, fechaCorta(hoja.fechaSalida)].filter(Boolean).join(' · ')}</Text>
          <Text style={[typeScale.cuerpoDestacado, { color: c.text }]} numberOfLines={1}>{hoja.choferNombre}</Text>
          <Text style={[typeScale.secundario, { color: c.textSecondary }]} numberOfLines={1}>{`Vehículo ${hoja.vehiculoPatente}`}</Text>
        </View>
        {estado && etiqueta ? <StatusChip estado={CHIP_DE_TONO[estado.info.tono] ?? 'pendiente'} label={etiqueta} /> : null}
        <ChevronRight size={20} color={c.textSecondary} />
      </PressableFx>
    </Entrada>
  )
})

/** Hojas de ruta de toda la empresa (MOD_VIAJES:Read). Por defecto las En curso, lo que cuenta "Rutas activas" de Inicio. */
export function HojasDeRutaScreen() {
  const c = useColors()
  const router = useRouter()
  const menu = useMenuLeading()
  // P17 A / MD-16: en tablet la lista es una columna centrada de FORM_MAX_WIDTH; en teléfono no cambia.
  const columna = useColumnaDeFormulario()
  const [clave, setClave] = useState<(typeof FILTROS)[number]['clave']>('enCurso')
  const filtro = FILTROS.find((f) => f.clave === clave) ?? FILTROS[0]
  const q = useHojasDeRuta({ estado: filtro.estado })
  const hojas = q.data ?? []
  const guardado = conservaLoGuardado(q.error, !!q.data)
  const sinConexionSinDatos = useSinConexionSinDatos(q)
  const abrirHoja = useCallback((id: string) => router.push({ pathname: '/(tabs)/logistica/consola', params: { id } } as never), [router])
  const renderHoja = useCallback(
    ({ item, index }: { item: HojaRutaListItemDto; index: number }) => <FilaDeHoja hoja={item} indice={index} onAbrir={abrirHoja} />,
    [abrirHoja],
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title="Hojas de ruta" subtitle="Todas las hojas" leading={menu ?? { kind: 'atras', onPress: () => router.back() }} />
      <View testID="hojas-filtros" style={[{ flexDirection: 'row', gap: space[2], padding: space[4], paddingBottom: space[2] }, columna]}>
        {FILTROS.map((f) => <FiltroChip key={f.clave} label={f.label} activo={f.clave === clave} onPress={() => setClave(f.clave)} />)}
      </View>
      {guardado ? (
        <View style={[{ paddingHorizontal: space[4], paddingTop: space[2] }, columna]}><AvisoGuardado guardadoA={q.dataUpdatedAt} /></View>
      ) : null}
      {q.isLoading ? (
        <ActivityIndicator color={c.brand} accessibilityLabel="Cargando las hojas de ruta" style={{ marginTop: space[8] }} />
      ) : (q.isError && !guardado) || sinConexionSinDatos ? (
        <ErrorDeConsulta error={q.error} titulo="No se pudieron cargar las hojas de ruta." onReintentar={() => { void q.refetch() }} />
      ) : hojas.length === 0 ? (
        <EstadoDePantalla tipo="vacio" titulo={filtro.vacio} />
      ) : (
        <FlatList {...LISTA_LARGA_PROPS}
          data={hojas}
          keyExtractor={(h) => h.id}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { void q.refetch() }} />}
          contentContainerStyle={[{ padding: space[4] }, columna]}
          renderItem={renderHoja}
        />
      )}
    </View>
  )
}
