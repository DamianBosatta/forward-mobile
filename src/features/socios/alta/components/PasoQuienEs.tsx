import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { maxFontScale, space, typeScale, useColors } from '@/libs/theme'
import { cuitDigitosFaltantes, cuitEsValido, formatearCuit } from '@/libs/reglas'
import { Button, Notice, Segmented, pesoRegular, pesoSemibold } from '@/core/ui/fw'
import { FiltroChip } from '@/core/ui/fw/FiltroChip'
import { CampoDeSocio } from '@/features/socios/components/CampoDeSocio'
import { OpcionesRadio } from '@/features/socios/components/OpcionesRadio'
import { avisoCuitIncompleto } from '@/features/clientes/components/ClienteForm'
import { TIPOS_PAGO } from '@/core/utils/cliente'
import { DIAS_DE_GRACIA_PROVISORIO } from '@/libs/reglas/socios'
import { OPCIONES_IVA, avisoCuitYaCargado, textoProvisorio } from '../lib/alta'
import type { useAltaDeSocio } from '../hooks/useAltaDeSocio'

type Alta = ReturnType<typeof useAltaDeSocio>

export const AYUDA_CUIT = '11 dígitos, con o sin guiones.'
export const CUIT_VALIDO = 'CUIT válido'
export const CUIT_YA_CARGADO = 'Este CUIT ya está cargado.'
export const AYUDA_CUIT_PROVISORIO = `Podés dejarlo vacío: lo completás en ${DIAS_DE_GRACIA_PROVISORIO} días.`

/** Step 1 ("¿Quién es?"): type, CUIT, razón social, IVA and, for a supplier, how it is paid. */
export function PasoQuienEs({ alta }: { alta: Alta }) {
  const c = useColors()
  const router = useRouter()
  const { datos, tipo, esCliente, provisorio, duplicado, bloqueadoPorCuit, cuitEnUso, cliente, proveedor } = alta
  const errores = alta.erroresVisibles('quien')
  const cuitTexto = datos.cuit.trim()
  const incompleto = cuitTexto !== '' && !cuitEsValido(datos.cuit)
  const errorCuit = bloqueadoPorCuit || cuitEnUso ? CUIT_YA_CARGADO : errores.cuit
  const valido = cuitTexto !== '' && !incompleto && !errorCuit
  const fichaDelDuplicado = () => duplicado && router.push(duplicado.tipo === 'cliente' ? { pathname: '/(tabs)/socios/[id]', params: { id: duplicado.id } } : { pathname: '/(tabs)/proveedores/[id]', params: { id: duplicado.id } })

  return (
    <View style={{ gap: space[4] }}>
      {alta.puedeCliente && alta.puedeProveedor ? (
        <Segmented
          accessibilityLabel="Tipo de socio"
          options={[{ value: 'cliente', label: 'Cliente' }, { value: 'proveedor', label: 'Proveedor' }]}
          value={tipo}
          onChange={alta.cambiarTipo}
        />
      ) : null}

      <View style={{ gap: space[1] }}>
        <CampoDeSocio
          label="CUIT"
          value={datos.cuit}
          onChangeText={v => alta.cambiarComun('cuit', v)}
          keyboardType="number-pad"
          placeholder={formatearCuit(esCliente ? '20123456789' : '30123456789')}
          help={provisorio ? AYUDA_CUIT_PROVISORIO : AYUDA_CUIT}
          error={errorCuit}
        />
        {incompleto && !errorCuit ? <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{avisoCuitIncompleto(cuitDigitosFaltantes(datos.cuit))}</Text> : null}
        {valido ? <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>{CUIT_VALIDO}</Text> : null}
      </View>

      {duplicado ? (
        <View style={{ gap: space[2] }}>
          <Notice tone="advertencia">{avisoCuitYaCargado(tipo, duplicado.razonSocial, duplicado.mismoLado)}</Notice>
          <Button label="Ver la ficha" variant="secundario" onPress={fichaDelDuplicado} />
        </View>
      ) : null}

      <CampoDeSocio
        label="Razón social"
        value={datos.razonSocial}
        onChangeText={v => alta.cambiarComun('razonSocial', v)}
        placeholder="Como figura en ARCA"
        error={errores.razonSocial}
      />

      <View accessibilityRole="radiogroup" accessibilityLabel="Condición frente al IVA" style={{ gap: space[2] }}>
        <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>
          Condición frente al IVA <Text style={{ ...pesoRegular, color: c.textSecondary }}>(opcional)</Text>
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {OPCIONES_IVA.map(o => (
            <FiltroChip key={o.label} rol="radio" label={o.label} activo={datos.condicionIva === o.value} onPress={() => alta.cambiarComun('condicionIva', o.value)} />
          ))}
        </View>
      </View>

      {!esCliente ? (
        <View style={{ gap: space[2] }}>
          <OpcionesRadio enPastilla titulo="Condición de pago" opciones={TIPOS_PAGO} valor={proveedor.datos.tipoPago} onChange={v => proveedor.cambiar('tipoPago', v)} />
          {proveedor.datos.tipoPago !== 'Contado' ? (
            <CampoDeSocio
              label={proveedor.datos.tipoPago === 'DiaFijoDelMes' ? 'Día del mes' : 'Días de plazo'}
              value={proveedor.datos.plazo}
              onChangeText={v => proveedor.cambiar('plazo', v.replace(/\D/g, ''))}
              keyboardType="number-pad"
              error={errores.pago}
            />
          ) : null}
          <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.textSecondary }}>Sin ella podés guardarlo, pero no cargarle compras.</Text>
        </View>
      ) : null}

      {esCliente && !provisorio ? (
        <Pressable accessibilityRole="button" onPress={() => cliente.cambiar('altaProvisoria', true)} android_ripple={{ color: c.surfaceAlt }} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.cuerpoDestacado, color: c.accentText }}>No tengo el CUIT ahora</Text>
        </Pressable>
      ) : null}
      {provisorio ? (
        <View style={{ gap: space[2] }}>
          <Notice tone="info" title="Alta provisoria">{textoProvisorio(DIAS_DE_GRACIA_PROVISORIO)}</Notice>
          <Button label="Prefiero cargar todo ahora" variant="secundario" onPress={() => cliente.cambiar('altaProvisoria', false)} />
        </View>
      ) : null}
    </View>
  )
}
