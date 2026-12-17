import React from 'react'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Check, Package } from 'lucide-react-native'
import { maxFontScale, space, typeScale, useColors } from '@/libs/theme'
import { Button, FormContainer } from '@/core/ui/fw'
import { PieDeFormulario } from '@/features/socios/components/PieDeFormulario'
import { avisoFaltanCondicionesDeCompra } from '@/features/proveedores/lib/proveedor'
import type { SocioGuardado } from '../hooks/useAltaDeSocio'

/** After saving: where to go next. The client can go straight to a sale; "Agregar otra dirección" is the client's file (addresses are managed there). */
export function AltaGuardada({ guardado, onOtro, onSalir }: { guardado: SocioGuardado; onOtro: () => void; onSalir: () => void }) {
  const c = useColors()
  const router = useRouter()
  const esCliente = guardado.tipo === 'cliente'
  const faltan = guardado.faltanCondicionesDeCompra ?? []
  const incompleto = !esCliente && faltan.length > 0
  const ficha = () => {
    onSalir()
    router.replace(esCliente ? { pathname: '/(tabs)/socios/[id]', params: { id: guardado.id } } : { pathname: '/(tabs)/proveedores/[id]', params: { id: guardado.id } })
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[8] }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceAlt }}>
          <Check size={28} color={c.accentText} />
        </View>
        <Text accessibilityRole="header" maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.tituloPantalla, color: c.text, textAlign: 'center' }}>{`${guardado.nombre} quedó guardado`}</Text>
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary, textAlign: 'center' }}>{esCliente ? 'Ya está en tu cartera.' : incompleto ? avisoFaltanCondicionesDeCompra(faltan) : 'Ya lo podés usar en tus compras.'}</Text>
      </View>
      <PieDeFormulario>
        <FormContainer style={{ gap: space[2] }}>
          {esCliente ? (
            <Button label="Cargar una venta" icon={Package} onPress={() => { onSalir(); router.replace({ pathname: '/(tabs)/ventas/nueva', params: { clienteId: guardado.id } }) }} />
          ) : null}
          <Button label={esCliente ? 'Agregar otra dirección' : incompleto ? 'Completar las condiciones de compra' : 'Ver el proveedor'} variant={esCliente ? 'secundario' : 'primario'} onPress={ficha} />
          <Button label={esCliente ? 'Cargar otro cliente' : 'Cargar otro proveedor'} variant="secundario" onPress={onOtro} />
        </FormContainer>
      </PieDeFormulario>
    </View>
  )
}
