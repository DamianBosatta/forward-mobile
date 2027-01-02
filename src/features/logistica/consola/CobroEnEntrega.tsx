import React, { useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { X } from 'lucide-react-native'
import { importe, maxFontScale, radii, space, typeScale, useColors } from '@/libs/theme'
import { AvisoPagadoAlChofer, Button, formatImporte, Field, Notice, OptionCard } from '@/core/ui/fw'
import { PressableFx } from '@/core/ui/fw/PressableFx'
import type { MedioCobroChofer } from '@/libs/api-client/logistica'
import { FotoEntrega } from './FotoEntrega'
import { TEXTO_SIN_CONEXION } from '@/core/api/errores'
import { mediosDelChofer, montoValidoDeLinea, nombreDelMedio, type LineaCobroForm } from './entrega'
import { redondear2 } from '@/libs/reglas/dinero'

interface Props {
  medios: MedioCobroChofer[] | undefined
  mediosError: boolean
  /** Los medios no llegaron a pedirse: no hay red y no están guardados. */
  mediosSinSenal?: boolean
  mediosCargando?: boolean
  lineas: LineaCobroForm[]
  onLineas: (lineas: LineaCobroForm[]) => void
  onSubiendo: (subiendo: boolean) => void
  /** Lámina ChoferEntrega: lo que hay que cobrar en la parada (lo decide el servidor): el importe de la factura. */
  aCobrar?: number | null
  /** "Factura A00012": el número de la nota de pedido, si el servidor lo manda. Sin él dice solo "Factura". */
  codigoFactura?: string | null
  /** Lo que falta cobrar y queda como deuda (chofer-04--mixto), si hay algo que decir. */
  faltaACuenta?: number | null
  /** "Sobran $ X" en rojo bajo los pagos: avisa, no frena. */
  aviso?: string | null
  /** Lo que el cliente ya debía antes de este pedido: solo informa (S18), en la cuenta del cliente (S8). */
  deudaAnterior?: number | null
  /** Lo que el cliente ya le pagó a un chofer y falta rendir: el saldo no lo descuenta, solo se avisa (null, ausente o 0: nada). */
  pagadoSinRendir?: number | null
  /**
   * "No paga" (S8): sin líneas, todo queda en su cuenta corriente y se sigue a cerrar la entrega. Sin esta función la
   * opción no se ofrece (la parada de solo cobro tiene su propio "No cobré").
   */
  onNoPaga?: () => void
  /** Entra directo a elegir el medio del próximo pago ("¿Sumar otro cobro? Sí"). */
  elegirAlEntrar?: boolean
}

/** Lo que se dice de cada forma de pago, en una línea (chofer-04). */
const DETALLE_MEDIO: Partial<Record<string, string>> = { Transferencia: 'Bancaria o billetera · Foto del comprobante', Cheque: 'Monto y foto del cheque' }

/**
 * Lámina chofer-04 con la maqueta cobro-chofer (S8): arriba la cuenta del cliente (deuda anterior, factura y total) y
 * cómo paga: Efectivo, Transferencia y Cheque (del servidor) y "No paga" (todo a su cuenta corriente). Cada pago
 * lleva un solo monto, sin "Te dio" ni vuelto. Pagos ya cargados con su X de 44 px; sumar otro lo pregunta "¿Sumar otro cobro?" al continuar. El servidor
 * imputa y valida.
 */
export function CobroEnEntrega({ medios, mediosError, mediosSinSenal, mediosCargando, lineas, onLineas, onSubiendo, aCobrar, codigoFactura, faltaACuenta, aviso, deudaAnterior, pagadoSinRendir, onNoPaga, elegirAlEntrar = false }: Props) {
  const c = useColors()
  const [agregando, setAgregando] = useState(elegirAlEntrar)
  const cambiar = (i: number, cambio: Partial<LineaCobroForm>) => onLineas(lineas.map((l, j) => (j === i ? { ...l, ...cambio } : l)))
  const agregar = (medio: MedioCobroChofer) => {
    onLineas([...lineas, { medio, monto: '', fotoUrl: null }])
    setAgregando(false)
  }
  const hayPagos = lineas.length > 0
  const elegirMedio = !hayPagos || agregando

  return (
    <View accessibilityLabel="Cobro" style={{ gap: space[3] }}>
      <CuentaDelCliente deudaAnterior={deudaAnterior} factura={aCobrar} codigoFactura={codigoFactura} />
      <AvisoPagadoAlChofer monto={pagadoSinRendir} testID="aviso-pagado-al-chofer" />
      {mediosError ? <Notice tone="peligro">No se pudieron cargar los medios de cobro.</Notice> : null}
      {mediosSinSenal ? <Notice tone="peligro">{`${TEXTO_SIN_CONEXION}. Los medios de cobro van a aparecer cuando vuelva la señal.`}</Notice> : null}
      {hayPagos ? <Text accessibilityRole="header" style={{ ...typeScale.seccion, color: c.text }}>Pagos de hoy</Text> : null}
      {lineas.map((l, i) => {
        const n = i + 1
        return (
          <View key={i} accessibilityLabel={`Cobro ${n}`} style={{ gap: space[2], padding: space[4], borderRadius: radii.fila, backgroundColor: c.surface }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <View accessibilityLabel={`Medio del cobro ${n}`} style={{ flex: 1 }}>
                <Text style={{ ...typeScale.seccion, color: c.text }}>{l.medio ? nombreDelMedio(l.medio) : 'Sin medio'}</Text>
                <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{`Pago ${n}`}</Text>
              </View>
              <BotonQuitar etiqueta={`Quitar cobro ${n}`} onPress={() => onLineas(lineas.filter((_, j) => j !== i))} />
            </View>
            <Field label={`Monto del cobro ${n}`} value={l.monto} onChangeText={(v) => cambiar(i, { monto: v })} keyboardType="decimal-pad" alignRight help={montoValidoDeLinea(l) != null ? formatImporte(montoValidoDeLinea(l) as number) : undefined} />
            {l.medio && l.medio.tipo !== 'Efectivo' ? (
              <FotoEntrega
                que={l.medio.tipo === 'Cheque' ? 'del cheque' : 'del comprobante'}
                destacada
                obligatoria
                ayuda={l.medio.tipo === 'Transferencia' ? 'La transferencia necesita la captura del comprobante.' : undefined}
                url={l.fotoUrl}
                onUrl={(url) => cambiar(i, { fotoUrl: url })}
                onSubiendo={onSubiendo}
              />
            ) : null}
          </View>
        )
      })}
      {aviso ? (
        <View style={{ gap: space[1] }}>
          <Text style={{ ...typeScale.cuerpoDestacado, color: c.danger, textAlign: 'right' }}>{aviso}</Text>
          <Text style={{ ...typeScale.secundario, color: c.textSecondary, textAlign: 'right' }}>Lo que sobra queda a favor del cliente en su cuenta.</Text>
        </View>
      ) : null}
      {faltaACuenta ? <Notice tone="info">{`Los ${formatImporte(faltaACuenta)} que faltan quedan en su cuenta corriente.`}</Notice> : null}
      {elegirMedio ? (
        <View accessibilityLabel={hayPagos ? 'Sumar otro pago' : '¿Cómo paga?'} style={{ gap: space[2] }}>
          <Text accessibilityRole="header" style={{ ...typeScale.tituloGrande, color: c.text }}>{hayPagos ? 'Sumar otro pago' : '¿Cómo paga?'}</Text>
          {mediosCargando ? <ActivityIndicator color={c.brand} accessibilityLabel="Cargando los medios de cobro" /> : null}
          {mediosDelChofer(medios).map((m) => (
            <OptionCard key={m.id} label={nombreDelMedio(m)} detail={DETALLE_MEDIO[m.tipo]} onPress={() => agregar(m)} />
          ))}
          {onNoPaga && !hayPagos && !mediosCargando ? <OpcionNoPaga onPress={onNoPaga} /> : null}
          {hayPagos ? <Button label="No sumo otro" variant="secundario" onPress={() => setAgregando(false)} /> : null}
        </View>
      ) : null}
    </View>
  )
}

/**
 * La cuenta del cliente arriba de cómo paga (S8): "Deuda anterior (CC)" en rojo, "Factura <nota de pedido>" con lo de
 * esta entrega y el total de las dos. Solo lo que manda el servidor: sin deuda no hay total (sería la factura repetida).
 */
function CuentaDelCliente({ deudaAnterior, factura, codigoFactura }: { deudaAnterior?: number | null; factura?: number | null; codigoFactura?: string | null }) {
  const c = useColors()
  const deuda = deudaAnterior != null && deudaAnterior > 0 ? deudaAnterior : null
  if (deuda == null && factura == null) return null
  const dato = { flexGrow: 1, flexBasis: 128, borderRadius: radii.fila, paddingHorizontal: space[4], paddingVertical: space[3], backgroundColor: c.surface }
  const rotulo = { ...typeScale.etiqueta, color: c.textSecondary, textTransform: 'uppercase' as const }
  return (
    <View accessibilityLabel="Cuenta del cliente" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
      {deuda != null ? (
        <View accessibilityLabel="Deuda anterior" style={dato}>
          <Text style={rotulo}>Deuda anterior (CC)</Text>
          <Text style={{ ...typeScale.seccion, ...importe, color: c.text }}>{formatImporte(deuda)}</Text>
        </View>
      ) : null}
      {factura != null ? (
        <View accessibilityLabel="Factura" style={dato}>
          <Text style={rotulo}>{codigoFactura ? `Factura ${codigoFactura}` : 'Factura'}</Text>
          <Text style={{ ...typeScale.seccion, ...importe, color: c.text }}>{formatImporte(factura)}</Text>
        </View>
      ) : null}
      {deuda != null && factura != null ? (
        <View accessibilityLabel="Total" style={{ ...dato, flexBasis: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', backgroundColor: c.surfaceAlt }}>
          {/* MV-10: at 130 % font the label gives way and the amount shrinks to fit on its line; never cut. */}
          <Text style={{ ...rotulo, flexShrink: 1 }} maxFontSizeMultiplier={maxFontScale}>Total con la deuda anterior</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ ...typeScale.seccion, ...importe, color: c.text }}>{formatImporte(redondear2(deuda + factura))}</Text>
        </View>
      ) : null}
    </View>
  )
}

/** "No paga": el mismo tamaño que las otras opciones, con contorno y texto de peligro porque todo queda como deuda. */
function OpcionNoPaga({ onPress }: { onPress: () => void }) {
  const c = useColors()
  return (
    <PressableFx
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel="No paga"
      accessibilityState={{ checked: false }}
      android_ripple={{ color: c.border }}
      style={{ minHeight: 76, justifyContent: 'center', paddingHorizontal: space[5], paddingVertical: space[3], borderRadius: radii.fila, backgroundColor: c.surface, borderWidth: 2, borderColor: c.chip.anulado.text }}
    >
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.seccionGrande, color: c.chip.anulado.text }}>No paga</Text>
      <Text maxFontSizeMultiplier={maxFontScale} style={{ ...typeScale.secundario, color: c.chip.anulado.text }}>Todo queda en su cuenta corriente</Text>
    </PressableFx>
  )
}

function BotonQuitar({ etiqueta, onPress }: { etiqueta: string; onPress: () => void }) {
  const c = useColors()
  return (
    <PressableFx
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      android_ripple={{ color: c.border }}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.iconoBoton, backgroundColor: c.surfaceAlt }}
    >
      <X size={22} color={c.text} strokeWidth={3} />
    </PressableFx>
  )
}
