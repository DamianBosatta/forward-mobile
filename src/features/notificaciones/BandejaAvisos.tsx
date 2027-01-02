import React, { memo, useCallback, useState } from 'react'
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { CheckCheck, ChevronDown, ChevronUp, Settings } from 'lucide-react-native'
import { maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, FormContainer, Notice, Segmented, TopBar, useMenuLeading, useInsetInferior } from '@/core/ui/fw'
import { AvisoGuardado } from '@/core/ui/fw/AvisoGuardado'
import { FilaActualizacion } from '@/core/ui/FilaActualizacion'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { conservaLoGuardado, esFallaDeRed } from '@/core/api/errores'
import { useSinConexionSinDatos } from '@/core/network/sinConexion'
import { Esqueletos } from '@/core/ui/estados/Esqueletos'
import { useBandejaAvisos } from '@/libs/api-client/notificaciones'
import { HayEnOtrosDepositos } from '@/features/deposito-sesion'
import { AvisoFila } from './AvisoFila'
import { CalendarioAvisosTabs } from '@/core/ui/fw/CalendarioAvisosTabs'
import { avisosEnOtrosDepositos, esAvisoFiscal, fiscalesSinLeer, SUSTANTIVO_AVISO } from './avisos'
import { conEncabezadosDeDia, destinoDelAviso, haceCuanto, type FilaDeBandeja } from './bandeja'
import type { Aviso } from '@/libs/api-client/notificaciones'
import { LISTA_LARGA_PROPS } from '@/core/ui/listaLargaProps'
import { useAbrirAviso } from './useAbrirAviso'
import { useDescartarAvisos } from './useDescartarAvisos'

type Filtro = 'todos' | 'sinLeer'
/** "Ver N más" / "Ver menos" (maqueta aprobada): borde punteado y texto de acento, sin relleno; 48 pt de alto. */
function VerMas({ expandida, ocultos, onPress }: { expandida: boolean; ocultos: number; onPress: () => void }) {
  const c = useColors()
  const Icono = expandida ? ChevronUp : ChevronDown
  const label = expandida ? 'Ver menos' : `Ver ${ocultos} más`
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: expandida }}
      onPress={onPress}
      android_ripple={{ color: c.surfaceAlt }}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], borderRadius: radii.tarjetaPlana, borderWidth: 1, borderStyle: 'dashed', borderColor: c.borderStrong }}
    >
      <Icono size={20} color={c.brandInk} />
      <Text maxFontSizeMultiplier={maxFontScale} style={[typeScale.cuerpoDestacado, { color: c.brandInk }]}>{label}</Text>
    </Pressable>
  )
}

/** Avisos que se ven sin expandir (propuesta aprobada: tres, y "Ver N más"). */
const AVISOS_VISIBLES = 3
/** Dos tarjetas de aviso mientras carga (propuesta Cuenta, frame 10). */
const AVISOS_CARGANDO = [{ alto: 110 }, { alto: 110 }]
const mensajeDe = (e: unknown, porDefecto: string) => (e instanceof Error && e.message ? e.message : porDefecto)

type FilaBandeja = FilaDeBandeja<Aviso>

/** Fila memoizada: encabezado de día o tarjeta de aviso; no se repinta si el aviso no cambió. */
const FilaDeBandeja = memo(function FilaDeBandeja({ item, onAbrir, onDescartar }: { item: FilaBandeja; onAbrir: ReturnType<typeof useAbrirAviso>['abrir']; onDescartar: (id: string) => void }) {
  const c = useColors()
  return (
    <FormContainer>
      {item.tipo === 'dia' ? (
        <Text accessibilityRole="header" style={{ ...typeScale.etiqueta, color: c.textSecondary, marginTop: space[2] }}>{item.titulo}</Text>
      ) : (
        <AvisoFila variante="tarjeta" aviso={item.aviso} destino={destinoDelAviso(item.aviso.accion)} cuando={haceCuanto(item.aviso.fechaCreacion)} onPress={() => onAbrir(item.aviso)} onDescartar={() => onDescartar(item.aviso.id)} />
      )}
    </FormContainer>
  )
})

/** Bandeja de avisos: lo que el servidor manda al usuario, más nuevo primero, de a páginas. */
export function BandejaAvisos() {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const router = useRouter()
  const menu = useMenuLeading()
  const [soloNoLeidas, setSoloNoLeidas] = useState(false)
  const q = useBandejaAvisos(soloNoLeidas)
  const { abrir, marcar } = useAbrirAviso()
  const { uno: descartarUno, todas: descartarTodas, descartar } = useDescartarAvisos()
  const [expandida, setExpandida] = useState(false)
  const avisos = (q.data?.pages.flatMap((p) => p.items) ?? []).filter((a) => !esAvisoFiscal(a.tipo))
  const pagina0 = q.data?.pages[0]
  const noLeidas = pagina0 ? Math.max(0, pagina0.noLeidas - fiscalesSinLeer(pagina0)) : 0
  const enOtros = avisosEnOtrosDepositos(pagina0)
  const ahora = Date.now()
  const ocultos = expandida ? 0 : Math.max(0, avisos.length - AVISOS_VISIBLES)
  const filas = conEncabezadosDeDia(expandida ? avisos : avisos.slice(0, AVISOS_VISIBLES), ahora)
  const sinRed = q.isError && esFallaDeRed(q.error)
  const sinConexion = useSinConexionSinDatos(q)
  // Sin conexión con avisos ya guardados: se siguen viendo, con un aviso; cualquier otro error los oculta como siempre.
  const guardado = conservaLoGuardado(q.error, avisos.length > 0)
  const verAvisos = !q.isError || guardado

  const renderFila = useCallback(({ item }: { item: FilaBandeja }) => <FilaDeBandeja item={item} onAbrir={abrir} onDescartar={descartarUno} />, [abrir, descartarUno])

  const vacio = q.isLoading ? (
    <Esqueletos bloques={AVISOS_CARGANDO} />
  ) : sinConexion || sinRed ? (
    <EstadoDePantalla tipo="sinConexion" titulo="No pudimos cargar los avisos" accion={{ label: 'Reintentar', onPress: () => void q.refetch() }} />
  ) : q.isError ? (
    <View style={{ gap: space[3] }}>
      <Notice tone="peligro">{mensajeDe(q.error, 'No se pudieron cargar los avisos.')}</Notice>
      <Button label="Reintentar" variant="secundario" onPress={() => void q.refetch()} />
    </View>
  ) : (
    <EstadoDePantalla
      tipo="vacio"
      titulo={soloNoLeidas ? 'No tenés avisos sin leer.' : 'No tenés avisos.'}
      texto="Acá te avisamos de tus ventas, cobros y pagos, vencimientos del calendario, facturación y stock."
      accion={soloNoLeidas ? undefined : { label: 'Crear evento en el calendario', onPress: () => router.push('/calendario?nuevo=1' as never) }}
    />
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar
        title="Avisos"
        subtitle={q.data ? (noLeidas > 0 ? `${noLeidas} sin leer` : 'Todo leído') : undefined}
        leading={menu}
        actions={[
          { icon: CheckCheck, accessibilityLabel: 'Marcar todas como leídas', onPress: () => marcar.mutate(undefined), disabled: noLeidas === 0 || marcar.isPending },
          { icon: Settings, accessibilityLabel: 'Preferencias de avisos', onPress: () => router.push('/avisos/preferencias' as never) },
        ]}
      />
      <FlatList {...LISTA_LARGA_PROPS}
        data={verAvisos ? filas : []}
        keyExtractor={(f) => f.clave}
        contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] + insetInferior }}
        refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()} />}
        ListHeaderComponent={
          <View style={{ gap: space[3] }}>
            <FormContainer style={{ gap: space[3] }}>
              <FilaActualizacion />
              {/* Propuesta Cuenta, frame 8: "Calendario | Avisos N" baja al cuerpo, arriba del filtro. */}
              <CalendarioAvisosTabs actual="avisos" sinLeer={noLeidas} onElegir={() => router.push('/calendario' as never)} />
              <Segmented<Filtro>
                accessibilityLabel="Filtrar avisos"
                value={soloNoLeidas ? 'sinLeer' : 'todos'}
                onChange={(v) => setSoloNoLeidas(v === 'sinLeer')}
                options={[
                  { value: 'todos', label: 'Todos' },
                  { value: 'sinLeer', label: noLeidas > 0 ? `Sin leer · ${noLeidas}` : 'Sin leer' },
                ]}
              />
            </FormContainer>
            {verAvisos && avisos.length > 0 ? (
              <FormContainer style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.etiqueta, color: c.textSecondary }}>{`${filas.filter((f) => f.tipo !== 'dia').length} de ${avisos.length}${q.hasNextPage ? '+' : ''} avisos`}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Descartar todas"
                  accessibilityState={{ disabled: descartar.isPending }}
                  disabled={descartar.isPending}
                  onPress={() => descartarTodas(avisos.length, !!q.hasNextPage)}
                  android_ripple={{ color: c.surfaceAlt }}
                  style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[2], marginRight: -space[2], borderRadius: radii.botonRecto }}
                >
                  <CheckCheck size={18} color={c.brandInk} />
                  <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.cuerpoDestacado, color: c.brandInk }}>Descartar todas</Text>
                </Pressable>
              </FormContainer>
            ) : null}
            {guardado ? <AvisoGuardado guardadoA={q.dataUpdatedAt || undefined} /> : null}
            {descartar.isError ? <Notice tone="peligro">{mensajeDe(descartar.error, 'No se pudo descartar. Probá de nuevo.')}</Notice> : null}
            {marcar.isError ? <Notice tone="peligro">{mensajeDe(marcar.error, 'No se pudo marcar como leído.')}</Notice> : null}
          </View>
        }
        ListEmptyComponent={<FormContainer>{vacio}</FormContainer>}
        renderItem={renderFila}
        ListFooterComponent={
          <>
            {avisos.length > AVISOS_VISIBLES ? (
              <FormContainer>
                <VerMas expandida={expandida} ocultos={ocultos} onPress={() => setExpandida((v) => !v)} />
              </FormContainer>
            ) : null}
            {q.hasNextPage && (expandida || avisos.length <= AVISOS_VISIBLES) ? (
              <FormContainer>
                <Button label="Ver avisos anteriores" variant="secundario" size="lg" loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} />
              </FormContainer>
            ) : null}
            {/* Los avisos salen de los eventos del calendario: no hay "crear aviso". */}
            {avisos.length > 0 ? (
            <FormContainer style={{ marginTop: space[2] }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Nuevo evento"
                onPress={() => router.push('/calendario?nuevo=1' as never)}
                android_ripple={{ color: c.surface2 }}
                style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ ...typeScale.cuerpoDestacado, color: c.brandInk, textAlign: 'center' }}>Nuevo evento</Text>
              </Pressable>
            </FormContainer>
            ) : null}
            {verAvisos && enOtros.length > 0 ? (
              <FormContainer style={{ marginTop: space[2] }}>
                <HayEnOtrosDepositos depositos={enOtros} que={SUSTANTIVO_AVISO} />
              </FormContainer>
            ) : null}
          </>
        }
      />
    </View>
  )
}
