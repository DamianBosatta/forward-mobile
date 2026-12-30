import React from 'react'
import { Text, View } from 'react-native'
import { importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { StatusChip, formatImporte } from '@/core/ui/fw'

/** Desde qué parte del tope usado la barra de crédito avisa en amarillo (v2: aviso arriba del 80 % de uso). */
export const USO_DE_CREDITO_EN_AVISO = 0.8

interface HeroSaldoProps {
  saldo: number
  /** Lo vencido que dice el servidor; null o 0, sin chip. */
  vencido: number | null
  /** Días hábiles de la deuda más vieja (SocioDetailDto): solo se dice junto a lo vencido. */
  diasDeudaMasVieja?: number | null
  /** Tope de crédito del cliente; sin tope no hay barra. */
  tope: number | null
  /** Crédito disponible que dice el servidor; negativo = pasado del tope. Null: sin renglón de crédito. */
  disponible: number | null
  /** Lo que lee el lector de pantalla del saldo ("Saldo $ X" en la ficha, "Saldo: $ X" en la cuenta). */
  accessibilityLabel: string
  /** Texto arriba de la cifra. Por defecto "Saldo"; la ficha de proveedor dice "Le debemos", "A favor" o "Al día". */
  etiqueta?: string
  /** Rótulo sobre la cifra (Finanzas: "Te deben", "Debés", "Por autorizar"). Si viene, manda sobre `etiqueta`. */
  titulo?: string
  /** Línea debajo de la cifra ("7 clientes con deuda"); la lee el lector junto con la cifra. */
  meta?: string
  /** La cifra ya escrita, cuando no es un importe (la cantidad de ventas por autorizar). */
  cifra?: string
  /** Reparto del saldo en las dos cuentas, dentro de la misma tarjeta. */
  desglose?: { tst: number; normal: number }
  /** El chip de lo vencido va arriba a la derecha. */
  vencidoArriba?: boolean
}

/** Las dos cuentas de un socio: rótulo a la vista y, si difiere, lo que lee el lector de pantalla. */
const CUENTAS = [
  { clave: 'tst', etiqueta: 'Cuenta TST', paraElLector: 'Cuenta TST' },
  { clave: 'normal', etiqueta: 'Normal (con factura)', paraElLector: 'Cuenta Normal (con factura)' },
] as const

/**
 * Hero de saldo (propuesta "Clientes como venta", frames 5, 11 y 13): una sola cifra grande sobre una tarjeta neutra con línea fina,
 * lo vencido con la deuda más vieja y la barra del crédito usado. Mobile no calcula vencimientos ni topes:
 * muestra lo que manda el servidor; la barra solo reparte el tope entre usado y disponible.
 */
export function HeroSaldo({ saldo, vencido, diasDeudaMasVieja, tope, disponible, accessibilityLabel, etiqueta, titulo, meta, cifra, desglose, vencidoArriba = false }: HeroSaldoProps) {
  const rotulo = titulo ?? etiqueta ?? 'Saldo'
  const c = useColors()
  const pasado = disponible !== null && disponible < 0
  const usado = tope !== null && disponible !== null ? Math.min(tope, Math.max(0, tope - disponible)) : 0
  const enAviso = pasado || (tope !== null && tope > 0 && usado / tope > USO_DE_CREDITO_EN_AVISO)
  const dias = vencido !== null && vencido > 0 && diasDeudaMasVieja ? diasDeudaMasVieja : null
  const chip = vencido !== null && vencido > 0 ? <StatusChip estado="anulado" label={`Vencido ${formatImporte(vencido)}`} /> : null
  const textoDias = dias ? (
    <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`Deuda más vieja: ${dias} ${dias === 1 ? 'día' : 'días'}`}</Text>
  ) : null
  return (
    <View
      testID="hero-saldo"
      style={{ backgroundColor: c.surface, borderRadius: radii.tarjetaPlana, padding: space[5], gap: space[3] }}
    >
      <View accessible accessibilityLabel={accessibilityLabel}>
        <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{rotulo}</Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[typeScale.cifraGrande, importe, { color: c.text }]}
        >
          {cifra ?? formatImporte(saldo)}
        </Text>
        {meta ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{meta}</Text> : null}
      </View>
      {chip && !vencidoArriba ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] }}>
          {chip}
          {textoDias}
        </View>
      ) : null}
      {chip && vencidoArriba ? textoDias : null}
      {tope !== null && disponible !== null ? (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Crédito usado"
          accessibilityValue={{ min: 0, max: tope, now: usado }}
          style={{ height: space[2], borderRadius: radii.pastilla, overflow: 'hidden' }}
        >
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.surfaceAlt }} />
          <View
            testID="hero-credito-relleno"
            style={{ height: space[2], width: `${tope > 0 ? (usado / tope) * 100 : 0}%`, backgroundColor: enAviso ? c.dangerFill : c.text }}
          />
        </View>
      ) : null}
      {disponible !== null ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] }}>
          <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{pasado ? 'Pasado del tope' : 'Crédito libre'}</Text>
          {pasado ? (
            <StatusChip estado="anulado" label={formatImporte(-disponible)} />
          ) : (
            <Text style={[typeScale.cuerpoDestacado, importe, { color: c.text }]}>{formatImporte(disponible)}</Text>
          )}
        </View>
      ) : null}
      {desglose ? (
        <View style={{ flexDirection: 'row', gap: space[3], borderTopWidth: 1, borderTopColor: c.border, paddingTop: space[3] }}>
          {CUENTAS.map(({ clave, etiqueta: cuenta, paraElLector }, i) => (
            <View
              key={clave}
              accessible
              accessibilityLabel={`${paraElLector}: ${formatImporte(desglose[clave])}`}
              style={{ flex: 1, minWidth: 0, gap: 2, borderLeftWidth: i === 0 ? 0 : 1, borderLeftColor: c.border, paddingLeft: i === 0 ? 0 : space[3] }}
            >
              <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{cuenta}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[typeScale.cuerpoDestacado, importe, { color: c.text }]}>{formatImporte(desglose[clave])}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {chip && vencidoArriba ? (
        <View testID="hero-vencido-arriba" style={{ position: 'absolute', top: space[4], right: space[4] }}>{chip}</View>
      ) : null}
    </View>
  )
}

/** TST y Normal en dos tarjetas con línea fina (frames 5 y 13), con la etiqueta que lee el lector de pantalla. */
export function SaldosPorCuenta({ tst, normal }: { tst: number; normal: number }) {
  const c = useColors()
  const tarjeta = ({ clave, etiqueta, paraElLector }: (typeof CUENTAS)[number], valor: number) => (
    <View
      key={clave}
      accessible
      accessibilityLabel={`${paraElLector}: ${formatImporte(valor)}`}
      style={{ flex: 1, minWidth: 0, backgroundColor: c.surface, borderRadius: radii.tarjetaPlana, padding: space[4], gap: 2 }}
    >
      <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{etiqueta}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[typeScale.titulo, importe, { color: c.text }]}>{formatImporte(valor)}</Text>
    </View>
  )
  return (
    <View style={{ flexDirection: 'row', gap: space[2] }}>
      {CUENTAS.map((cuenta) => tarjeta(cuenta, { tst, normal }[cuenta.clave]))}
    </View>
  )
}
