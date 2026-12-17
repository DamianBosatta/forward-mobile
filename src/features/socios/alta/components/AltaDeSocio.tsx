import React from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Clock } from 'lucide-react-native'
import { maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, FormContainer, Notice, TopBar } from '@/core/ui/fw'
import { EstadoDePantalla } from '@/core/ui/fw/EstadoDePantalla'
import { PieDeFormulario } from '@/features/socios/components/PieDeFormulario'
import { useAltaDeSocio } from '../hooks/useAltaDeSocio'
import { SUBTITULO_QUIEN_PROVEEDOR, TITULOS, TITULO_CONTACTO_PROVEEDOR, type TipoSocio } from '../lib/alta'
import { AltaGuardada } from './AltaGuardada'
import { PasoContacto } from './PasoContacto'
import { PasoEntrega } from './PasoEntrega'
import { PasoQuienEs } from './PasoQuienEs'
import { PasoRevisar } from './PasoRevisar'

export const SIN_PERMISO_ALTA = { titulo: 'No tenés permiso para dar de alta', texto: 'Pedile a quien administra los permisos el acceso para crear clientes o proveedores.' }

function Avance({ indice, total, provisorio }: { indice: number; total: number; provisorio: boolean }) {
  const c = useColors()
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Avance del alta" accessibilityValue={{ min: 0, max: total, now: indice + 1 }} style={{ gap: space[2] }}>
      <View style={{ flexDirection: 'row', gap: space[1] }}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: radii.pastilla, backgroundColor: i <= indice ? c.accentText : c.surfaceAlt }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{`Paso ${indice + 1} de ${total}`}</Text>
        {provisorio ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1], paddingHorizontal: space[2], minHeight: 24, borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt }}>
            <Clock size={12} color={c.textSecondary} />
            <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.etiqueta, color: c.textSecondary }}>Provisorio</Text>
          </View>
        ) : null}
      </View>
    </View>
  )
}

/**
 * Alta of a new client (4 steps) or supplier (3 steps), from the approved maquetas (alta-cliente). The rules and the save
 * are those of the old forms (`useClienteForm`, `useProveedorForm`); editing a socio keeps using those forms.
 */
export function AltaDeSocio({ tipoInicial }: { tipoInicial: TipoSocio }) {
  // "Cargar otro" starts over: a new key throws the whole state away.
  const [clave, setClave] = React.useState(0)
  return <AltaPorPasos key={clave} tipoInicial={tipoInicial} alCargarOtro={() => setClave(k => k + 1)} />
}

function AltaPorPasos({ tipoInicial, alCargarOtro }: { tipoInicial: TipoSocio; alCargarOtro: () => void }) {
  const c = useColors()
  const router = useRouter()
  const alta = useAltaDeSocio(tipoInicial)
  const { esCliente, paso, indice, pasos, guardando, error } = alta
  const nombre = esCliente ? 'cliente' : 'proveedor'
  if (alta.sinPermiso) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title={`Nuevo ${nombre}`} leading={{ kind: 'atras', onPress: () => router.back() }} />
        <EstadoDePantalla tipo="sinPermiso" titulo={SIN_PERMISO_ALTA.titulo} texto={SIN_PERMISO_ALTA.texto} accion={{ label: 'Volver', onPress: () => router.back() }} />
      </View>
    )
  }
  if (alta.guardado) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar title={`Nuevo ${nombre}`} leading={{ kind: 'atras', onPress: () => router.back() }} />
        <AltaGuardada guardado={alta.guardado} onSalir={alta.soltar} onOtro={() => { alta.soltar(); alCargarOtro() }} />
      </View>
    )
  }

  const encabezado = paso === 'contacto' && !esCliente ? TITULO_CONTACTO_PROVEEDOR : { ...TITULOS[paso], subtitulo: paso === 'quien' && !esCliente ? SUBTITULO_QUIEN_PROVEEDOR : TITULOS[paso].subtitulo }
  const ultimoAntesDeRevisar = pasos[indice + 1] === 'revisar'
  const enRevisar = paso === 'revisar'

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title={`Nuevo ${nombre}`} leading={{ kind: 'atras', onPress: indice > 0 ? alta.atras : () => router.back() }} />
      <ScrollView contentContainerStyle={{ paddingVertical: space[4] }} keyboardShouldPersistTaps="handled">
        <FormContainer style={{ paddingHorizontal: space[4], gap: space[4] }}>
          <Avance indice={indice} total={pasos.length} provisorio={alta.provisorio} />
          <View style={{ gap: space[1] }}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.tituloPantalla, color: c.text }}>{encabezado.titulo}</Text>
            <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{encabezado.subtitulo}</Text>
          </View>
          {paso === 'quien' ? <PasoQuienEs alta={alta} /> : null}
          {paso === 'entrega' ? <PasoEntrega alta={alta} /> : null}
          {paso === 'contacto' ? <PasoContacto alta={alta} /> : null}
          {enRevisar ? <PasoRevisar alta={alta} /> : null}
          {enRevisar && error ? <Notice tone="peligro" title={`No pudimos guardar el ${nombre}.`}>{error}</Notice> : null}
        </FormContainer>
      </ScrollView>
      <PieDeFormulario>
        <FormContainer>
          {alta.provisorio ? (
            <Button label="Guardar como provisorio" onPress={() => { void alta.guardar() }} loading={guardando} disabled={alta.bloqueadoPorCuit} />
          ) : enRevisar ? (
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              {esCliente ? (
                <>
                  <View style={{ flex: 1 }}><Button label={guardando ? 'Guardando…' : error ? 'Reintentar' : 'Guardar'} variant="secundario" onPress={() => { void alta.guardar() }} disabled={guardando} /></View>
                  <View style={{ flex: 1 }}><Button label="Guardar y vender" onPress={() => { void alta.guardar('vender') }} loading={guardando} /></View>
                </>
              ) : (
                <>
                  <View style={{ flex: 1 }}><Button label="Atrás" variant="secundario" onPress={alta.atras} disabled={guardando} /></View>
                  <View style={{ flex: 2 }}><Button label={guardando ? 'Guardando…' : error ? 'Reintentar' : 'Guardar proveedor'} onPress={() => { void alta.guardar() }} loading={guardando} /></View>
                </>
              )}
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              {indice > 0 ? <View style={{ flex: 1 }}><Button label="Atrás" variant="secundario" onPress={alta.atras} /></View> : null}
              <View style={{ flex: 2 }}><Button label={ultimoAntesDeRevisar ? 'Revisar' : 'Siguiente'} onPress={alta.siguiente} disabled={paso === 'quien' && alta.bloqueadoPorCuit} /></View>
            </View>
          )}
        </FormContainer>
      </PieDeFormulario>
    </View>
  )
}
