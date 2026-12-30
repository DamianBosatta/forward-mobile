import React from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import { ChevronRight, Lock, Phone } from 'lucide-react-native'
import { GROSOR_CONTORNO, importe, marcaDeContorno, radii, space, typeScale, useColors } from '@/libs/theme'
import { AvisoPagadoAlChofer, FilaDeSocio, hayPagadoSinRendir, textoPagadoAlChofer, StatusChip, formatImporte } from '@/core/ui/fw'
import type { SocioListDto } from '@/libs/api-client/types'
import { urlLlamar } from '../lib/contacto'
import { direccionDeEntrega, inicialesDeDireccion, nombreDelCliente } from '@/core/utils/cliente'
import { ChipAntiguedadDeuda } from '@/features/cuentas/components/ChipAntiguedadDeuda'
import { chipAntiguedadDeuda } from '@/features/cuentas/lib/antiguedadDeuda'
import { FilaDeCartera } from '@/features/socios/components/FilaDeCartera'
import { saldoEnPalabras } from '@/features/socios/lib/saldo'

interface ClienteCardProps {
  cliente: SocioListDto
  onPress: () => void
  /** En tablet, el cliente abierto en el panel de la derecha. */
  seleccionado?: boolean
  /** Flecha al final de la fila (lista de cuentas; también con `variante="cartera"`). Por defecto, sin flecha. */
  chevron?: boolean
  /** Chip con la antigüedad de la deuda más vieja (lista "Me deben" de Cuentas). Por defecto, sin chip. */
  conAntiguedad?: boolean
  /**
   * 'fila' (por defecto): la fila plana de siempre. 'cartera': la fila de la lista de Clientes con la visual de
   * "Elegir cliente" de la venta (iniciales, saldo en el renglón de los chips, Llamar redondo; propuesta frames 1 y 2).
   * 'lista': la de la pantalla Clientes (`FilaDeCartera`: saldo en palabras, WhatsApp y tres puntos).
   */
  variante?: 'fila' | 'cartera' | 'lista'
  /** Con `variante="lista"`: los tres puntos y el WhatsApp sin teléfono. */
  onMenu?: () => void
  onSinTelefono?: () => void
  /** Con `variante="cartera"`: la fila es una tarjeta propia (radio `tarjetaPlana`); `primera` ya no cambia el aspecto. */
  primera?: boolean
  ultima?: boolean
}

/** Cartera ajena: el tag del candado; el nombre del vendedor (si viene) va en la línea "Vendedor: …". */
export const TAG_CARTERA_AJENA = 'Cartera de otro vendedor'
/** Lo mismo en la pantalla Clientes y en la ficha, en lugar del saldo. */
export const CLIENTE_DE_OTRO = 'Cliente de otro vendedor'
export const SALDO_RESERVADO = 'Saldo reservado'
const sinAccion = () => {}

/** Segunda línea en la pantalla Clientes, repetida como subtítulo de los tres puntos. */
export function lineaDeCliente(cliente: SocioListDto): string {
  // "De la casa" solo aporta cuando no es de la cartera propia.
  const deLaCasa = cliente.deLaCasa && !cliente.esPropio ? 'Cliente de la casa' : null
  return [nombreDelCliente(cliente), cliente.localidad?.trim(), deLaCasa].filter(Boolean).join(' · ')
}

/**
 * Fila plana de cliente (lámina clientes-lista): la dirección de entrega es el título (línea 1) con el saldo a la
 * derecha; el nombre y la localidad van en la línea 2, aparte. El saldo se muestra solo si el servidor dice que
 * este usuario puede verlo; sin permiso hay un candado y el tag de cartera ajena. La deuda vencida, solo si el
 * servidor la informa (la redacta igual que el saldo).
 */
export function ClienteCard({ cliente, onPress, seleccionado = false, chevron = false, conAntiguedad = false, variante = 'fila', primera: _primera = false, ultima = false, onMenu = sinAccion, onSinTelefono = sinAccion }: ClienteCardProps) {
  const c = useColors()
  const direccion = direccionDeEntrega(cliente)
  const nombre = nombreDelCliente(cliente)
  const verSaldo = cliente.puedeVerSaldo
  const saldo = verSaldo ? formatImporte(cliente.saldoAmount) : null
  const sinDeuda = verSaldo && !(cliente.saldoAmount > 0)
  const localidad = cliente.localidad?.trim() || null
  const telefono = cliente.telefono?.trim() || null
  // La deuda vencida solo se dice con importe a quien el servidor deja ver el saldo.
  const vencida = cliente.tieneDeudaVencida === true && verSaldo
  const vencido = vencida ? formatImporte(cliente.deudaVencidaAmount) : null
  const vendedor = cliente.vendedorResponsableNombre?.trim() || null
  // El servidor manda null sin permiso de saldo o sin deuda pendiente; sin dato, ni chip ni texto.
  const dias = conAntiguedad && verSaldo ? cliente.diasDeudaMasVieja : null
  const antiguedad = chipAntiguedadDeuda(dias)?.texto
  // Lo que ya pagó al chofer y falta rendir: solo a quien el servidor deja ver el saldo.
  const sinRendir = verSaldo ? cliente.pagadoAlChoferSinRendir : null
  const avisoSinRendir = <AvisoPagadoAlChofer monto={sinRendir} compacto />
  const linea2 = [nombre, localidad].filter(Boolean).join(' · ')
  const accessibilityLabel = [direccion, vencida && 'deuda vencida', nombre, localidad, saldo && !sinDeuda && `debe ${saldo}`, antiguedad, !verSaldo && TAG_CARTERA_AJENA].filter(Boolean).join(', ')
  const secundario = (t: string) => <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{t}</Text>
  // MC-20: "Sin deuda" y el vendedor en una sola línea con separador, no dos textos pegados.
  const lineaDeuda = sinDeuda || vendedor ? secundario([sinDeuda ? 'Sin deuda' : null, vendedor ? `Vendedor: ${vendedor}` : null].filter(Boolean).join(' · ')) : null
  const tagAjena = !verSaldo ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space[1], backgroundColor: c.surface2, borderRadius: radii.pastilla, paddingVertical: space[1], paddingHorizontal: 10 }}>
      <Lock size={12} color={c.textSecondary} />
      <Text style={[typeScale.etiqueta, { color: c.textSecondary }]}>{TAG_CARTERA_AJENA}</Text>
    </View>
  ) : null
  const llamar = telefono ? () => Linking.openURL(urlLlamar(telefono)) : null
  const importeDeuda = <Text style={[typeScale.cuerpoDestacado, importe, { color: c.text }]}>{saldo}</Text>

  if (variante === 'lista') {
    return (
      <FilaDeCartera
        titulo={direccion}
        linea2={lineaDeCliente(cliente)}
        nombre={nombre || direccion}
        telefono={telefono}
        saldo={verSaldo ? saldoEnPalabras(cliente.saldoAmount, 'cliente') : { reservado: CLIENTE_DE_OTRO }}
        vencido={vencida ? cliente.deudaVencidaAmount : null}
        vendedor={cliente.esPropio ? null : vendedor}
        extra={avisoSinRendir}
        detalleAccesible={hayPagadoSinRendir(sinRendir) ? textoPagadoAlChofer(sinRendir) : undefined}
        seleccionado={seleccionado}
        onPress={onPress}
        onMenu={onMenu}
        onSinTelefono={onSinTelefono}
      />
    )
  }

  if (variante === 'cartera') {
    const extras = (
      <>
        {/* v2: el candado lleva texto y va debajo del nombre, para que la dirección no se corte. */}
        {!verSaldo ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Lock size={14} color={c.textSecondary} />
            {secundario(SALDO_RESERVADO)}
          </View>
        ) : null}
        {lineaDeuda}
        <ChipAntiguedadDeuda dias={dias} />
        {vencido ? <StatusChip estado="anulado" label={`Vencido ${vencido}`} /> : null}
        {avisoSinRendir}
        {tagAjena}
      </>
    )
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ selected: seleccionado }}
        onPress={onPress}
        android_ripple={{ color: c.surface2 }}
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: space[3],
          minHeight: 64,
          marginHorizontal: space[4],
          marginBottom: ultima ? 0 : space[2],
          paddingVertical: space[3] - GROSOR_CONTORNO,
          paddingLeft: space[4] - GROSOR_CONTORNO,
          paddingRight: space[2] - GROSOR_CONTORNO,
          overflow: 'hidden',
          ...marcaDeContorno(c, seleccionado, c.surface),
          borderRadius: radii.tarjetaPlana,
        }}
      >
        <View
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{inicialesDeDireccion(direccion)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{direccion}</Text>
          {linea2 ? <Text numberOfLines={1} style={{ ...typeScale.secundario, color: c.textSecondary }}>{linea2}</Text> : null}
          <View style={{ marginTop: space[2], flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', rowGap: space[1], columnGap: space[2] }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[1], flexShrink: 1 }}>{extras}</View>
            {saldo && !sinDeuda ? (
              // MP-1: el importe dice qué es ("Debe $ X"), como "Le debemos $ X" en proveedores.
              <View testID="saldo-cliente" style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[1], marginLeft: 'auto' }}>
                {secundario('Debe')}
                {importeDeuda}
              </View>
            ) : null}
          </View>
        </View>
        {llamar ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Llamar"
            accessibilityHint={direccion}
            onPress={llamar}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}
          >
            <Phone size={20} color={c.brandInk} />
          </Pressable>
        ) : null}
        {chevron ? (
          <View testID="fila-chevron" style={{ alignSelf: 'center' }}>
            <ChevronRight size={20} color={c.textSecondary} />
          </View>
        ) : null}
      </Pressable>
    )
  }

  return (
    <FilaDeSocio
      titulo={direccion}
      lineasTitulo={2}
      linea2={linea2}
      seleccionado={seleccionado}
      onPress={onPress}
      chevron={chevron}
      accessibilityLabel={accessibilityLabel}
      derecha={
        saldo && !sinDeuda ? (
          // MP-1: "Debe" sobre el importe, en columna para no quitarle ancho a la dirección.
          <View testID="saldo-cliente" style={{ alignItems: 'flex-end' }}>
            {secundario('Debe')}
            {importeDeuda}
          </View>
        ) : sinDeuda ? null : (
          <Lock size={16} color={c.textSecondary} accessibilityLabel={SALDO_RESERVADO} />
        )
      }
      extra={
        <>
          {/* "Sin deuda" va debajo y no junto al título: a 360dp le sacaba el lugar a la dirección. */}
          {lineaDeuda}
          <ChipAntiguedadDeuda dias={dias} />
          {vencido ? <StatusChip estado="anulado" label={`Vencido ${vencido}`} /> : null}
          {avisoSinRendir}
          {tagAjena}
        </>
      }
      accion={llamar ? { icono: Phone, label: 'Llamar', hint: direccion, onPress: llamar } : undefined}
    />
  )
}
