import React, { useEffect } from 'react'
import { Modal, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check } from 'lucide-react-native'
import { marcaDeContorno, importe, radii, space, typeScale, useColors } from '@/libs/theme'
import { Progress, formatImporte, useColumnaDeFormulario } from '@/core/ui/fw'
import { marcaDeHecho } from '@/core/ui/fw/marcaDeHecho'
import { safeHaptics } from '@/core/utils/haptics'
import type { ParadaDto } from '@/libs/api-client/types'
import { PasoSiguiente, TEXTO_ULTIMA_PARADA, type PropsDePaso } from './PasoSiguiente'
import { textoDeAvance } from './hojaDeRuta'
import { textoPiezas } from './piezasParada'
import { useEntregaGuardada, type EstadoEntregaGuardada } from '../hooks/useEntregaGuardada'

/** F702: qué dice el aviso según dónde está la entrega guardada (cola de la consola). */
const AVISO_GUARDADA: Record<EstadoEntregaGuardada, string> = {
  enElTelefono: 'Entrega guardada en el teléfono. Se manda sola cuando haya señal.',
  enviada: 'Entrega enviada.',
  paraRevisar: 'El servidor no la aceptó. Revisala en las acciones sin mandar.',
  descartada: 'Entrega descartada: no se mandó.',
}

interface Props extends PropsDePaso {
  parada: ParadaDto
  /** Lo que se cobró en esta parada (0 si quedó todo en la cuenta). */
  cobrado: number
  piezas: number
  hechas: number
  total: number
  /** Cierra la pantalla sin abrir el mapa ("Atrás" del teléfono). */
  onCerrar: () => void
  /** Clave de cola de la entrega guardada en el teléfono (sin señal); el aviso sigue su estado. `null`: se mandó con señal. */
  claveCola?: string | null
}

/** The delivery is named by its address; the name goes on its own line, and is the title only without an address. */
function lineasDeEntrega({ clienteNombre, direccion }: { clienteNombre: string; direccion?: string | null }) {
  return direccion ? { principal: direccion, detalle: clienteNombre } : { principal: clienteNombre, detalle: null }
}

/**
 * Lámina chofer-06: la entrega quedó registrada. Muestra lo que se llevó la parada, el avance del
 * viaje y la próxima parada, con un solo botón grande. Vibra una vez al aparecer (éxito).
 */
export function EntregaLista({ parada, cobrado, piezas, hechas, total, siguiente, onSiguiente, onDeposito, onTermine, onCerrar, claveCola = null }: Props) {
  const c = useColors()
  const { bottom } = useSafeAreaInsets()
  const columna = useColumnaDeFormulario()
  const guardada = useEntregaGuardada(claveCola)
  const listo = marcaDeHecho(c)
  const esCobro = !!siguiente && 'cobro' in siguiente
  const esProveedor = !!siguiente && 'proveedor' in siguiente
  const sigue = siguiente && ('proveedor' in siguiente
    ? { clienteNombre: siguiente.proveedor.proveedorNombre, direccion: siguiente.proveedor.direccion }
    : 'cobro' in siguiente ? siguiente.cobro : siguiente.parada)
  const entregada = lineasDeEntrega(parada)
  const proxima = sigue ? lineasDeEntrega(sigue) : null
  const tituloDeLoQueSigue = ['Sigue', siguiente?.numero ? `Parada ${siguiente.numero}` : null, esCobro ? 'Solo cobro' : null, esProveedor ? 'Proveedor' : null].filter(Boolean).join(' · ')
  useEffect(() => {
    safeHaptics.notification('success')
  }, [])
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={siguiente ? onCerrar : onTermine} testID="entrega-lista-modal">
      <View accessibilityLabel="Entrega lista" style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ flex: 1, padding: space[4], gap: space[4], justifyContent: 'center', ...columna }}>
          {/* Tarjeta de "hecho": disco en tinta con el tilde verde, todo el texto en tinta. */}
          <View testID="entrega-hecha" style={{ backgroundColor: listo.fondo, borderRadius: radii.tarjetaGrande, padding: space[6], gap: space[2], alignItems: 'center' }}>
            <View style={{ width: 96, height: 96, borderRadius: radii.pastilla, backgroundColor: listo.tinta, alignItems: 'center', justifyContent: 'center' }}>
              <Check size={52} color={listo.fondo} strokeWidth={3} />
            </View>
            <Text accessibilityRole="header" style={{ ...typeScale.tituloPantalla, lineHeight: 42, color: listo.tinta, textAlign: 'center' }}>Entrega lista</Text>
            <Text style={{ ...typeScale.cuerpoDestacado, color: listo.tinta, textAlign: 'center' }}>{entregada.principal}</Text>
            {entregada.detalle ? <Text style={{ ...typeScale.cuerpo, color: listo.tinta, textAlign: 'center' }}>{entregada.detalle}</Text> : null}
            <Text style={{ ...typeScale.cuerpoDestacado, ...importe, color: listo.tinta, textAlign: 'center' }}>
              {`${textoPiezas(piezas)} · cobrado ${formatImporte(cobrado)}`}
            </Text>
            {guardada ? (
              <Text style={{ ...typeScale.cuerpo, color: listo.tinta, textAlign: 'center' }}>{AVISO_GUARDADA[guardada]}</Text>
            ) : null}
          </View>
          <View style={{ backgroundColor: c.surface, borderRadius: radii.tarjetaGrande, padding: space[5], gap: space[3] }}>
            <Text style={{ ...typeScale.titulo, color: c.text }}>{textoDeAvance(hechas, total)}</Text>
            <PuntosDeAvance hechas={hechas} total={total} />
            {proxima ? (
              <View accessibilityLabel="Próxima parada" style={{ gap: space[1] }}>
                <Text style={{ ...typeScale.etiqueta, color: c.textSecondary, textTransform: 'uppercase' }}>{tituloDeLoQueSigue}</Text>
                <Text style={{ ...typeScale.seccion, color: c.text }}>{proxima.principal}</Text>
                {proxima.detalle ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{proxima.detalle}</Text> : null}
              </View>
            ) : (
              <Text style={{ ...typeScale.cuerpo, color: c.textSecondary }}>{TEXTO_ULTIMA_PARADA}</Text>
            )}
          </View>
        </View>
        <View style={{ backgroundColor: c.bg, padding: space[4], paddingBottom: space[4] + bottom }}>
          <View style={{ gap: space[2], ...columna }}>
            <PasoSiguiente siguiente={siguiente} onSiguiente={onSiguiente} onDeposito={onDeposito} onTermine={onTermine} />
          </View>
        </View>
      </View>
    </Modal>
  )
}

const PUNTO = 16
const MAXIMO_DE_PUNTOS = 16

/**
 * Una parada por punto: hechas en `marcaDeHecho` con tilde, la que sigue con `marcaDeContorno` y las demás solo con borde. Con más
 * de 16 paradas los puntos no entran y queda la barra. La lectura de pantalla sale del rol y el valor, no de los puntos.
 */
function PuntosDeAvance({ hechas, total }: { hechas: number; total: number }) {
  const c = useColors()
  const listo = marcaDeHecho(c)
  if (total > MAXIMO_DE_PUNTOS) return <Progress value={hechas} max={total} accessibilityLabel="Paradas hechas" />
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Paradas hechas"
      accessibilityValue={{ min: 0, max: total, now: hechas }}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}
    >
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          testID="punto-de-avance"
          style={{
            width: PUNTO,
            height: PUNTO,
            borderRadius: radii.pastilla,
            alignItems: 'center',
            justifyContent: 'center',
            ...(i < hechas
              ? { backgroundColor: listo.fondo }
              : i === hechas
                ? marcaDeContorno(c, true)
                : { backgroundColor: 'transparent', borderWidth: 2, borderColor: c.borderStrong }),
          }}
        >
          {i < hechas ? <Check size={12} color={listo.tinta} strokeWidth={3} /> : null}
        </View>
      ))}
    </View>
  )
}
