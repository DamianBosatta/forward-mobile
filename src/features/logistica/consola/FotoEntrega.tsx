import React, { useState } from 'react'
import { Image, Text, View } from 'react-native'
import { Camera } from 'lucide-react-native'
import { onlineManager } from '@tanstack/react-query'
import { radii, space, typeScale, useColors } from '@/libs/theme'
import { Button, Notice } from '@/core/ui/fw'
import { uploadFotoEntrega } from '@/libs/api-client/media'
import { partesArgentina } from '@/core/utils/fecha'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { esSinRespuesta } from '@/core/api/errores'
import { guardarFotoPendiente } from '../cola/fotoPendiente'
import { CamaraChofer } from './CamaraChofer'

interface Props {
  /** "del remito firmado", "del comprobante del cobro 2"… arma "Sacar foto …" y "Foto … cargada". */
  que: string
  url: string | null
  onUrl: (url: string) => void
  /** Avisa mientras sube: la entrega no se confirma con una foto a medio subir. */
  onSubiendo: (subiendo: boolean) => void
  ayuda?: string
  /** Lámina ChoferCamara: cómo encuadrar. Se muestra mientras no hay foto. */
  guia?: string
  /** Lámina ChoferEntrega/ChoferListo: título de la sección con su estado (Obligatoria, Opcional, Lista). */
  titulo?: string
  obligatoria?: boolean
  /** Lámina ChoferListo: qué foto es ("Remito NTE16918"). */
  referencia?: string
  /** Lámina ChoferCamara: dónde (la dirección de la parada), en el subtítulo de la cámara. */
  lugar?: string
  /** Botón de sacar la foto llamativo (primario) mientras falta: transferencia y cheque del chofer. */
  destacada?: boolean
}

/** Lámina Camara (E5): solo la cámara del teléfono, nunca la galería. */
const SIN_GALERIA = 'Sin galería: la foto se saca ahora, para que no se pueda usar una vieja.'

const hhmm = (ms: number) => {
  const p = partesArgentina(ms)
  return `${String(p.hora).padStart(2, '0')}:${String(p.minuto).padStart(2, '0')}`
}

/**
 * La cámara propia y la subida en el acto a `upload-entrega`, compartidas por `FotoEntrega` y `FirmarRemito`: el
 * reintento de la entrega reusa la misma URL.
 *
 * `onLocal` (solo el remito, MR-05): sin señal, o si la subida no tiene respuesta, la foto se guarda en el teléfono
 * (`cola/fotoPendiente`) y se avisa su nombre; la cola de la consola la sube después. Sin `onLocal` nada cambia.
 */
export function useFotoEntrega(
  onUrl: (url: string) => void,
  onSubiendo: (subiendo: boolean) => void,
  opciones: { onLocal?: (nombre: string) => void } = {},
) {
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sacadaA, setSacadaA] = useState<number | null>(null)
  const [camara, setCamara] = useState(false)

  const sacar = () => {
    setError(null)
    setCamara(true)
  }

  const subir = async (uri: string) => {
    setCamara(false)
    setSubiendo(true)
    onSubiendo(true)
    const { onLocal } = opciones
    const guardarLocal = async () => {
      onLocal?.(await guardarFotoPendiente(uri))
      setSacadaA(Date.now())
    }
    try {
      if (onLocal && !onlineManager.isOnline()) {
        await guardarLocal()
        return
      }
      try {
        onUrl(await uploadFotoEntrega(uri))
        setSacadaA(Date.now())
      } catch (e) {
        if (!onLocal || !esSinRespuesta(e)) throw e
        await guardarLocal()
      }
    } catch (e) {
      setError(mensajeDelServidor(e, 'No se pudo subir la foto. Probá de nuevo.'))
    } finally {
      setSubiendo(false)
      onSubiendo(false)
    }
  }

  return { subiendo, error, sacadaA, camara, sacar, subir, cerrarCamara: () => setCamara(false) }
}

/** Foto con la cámara propia de la app (lámina ChoferCamara), subida en el acto a `upload-entrega`: el reintento de la entrega reusa la misma URL. */
export function FotoEntrega({ que, url, onUrl, onSubiendo, ayuda, guia, titulo, obligatoria, referencia, lugar, destacada }: Props) {
  const c = useColors()
  const { subiendo, error, sacadaA, camara, sacar, subir, cerrarCamara } = useFotoEntrega(onUrl, onSubiendo)

  const estado = url ? 'Lista' : obligatoria ? 'Obligatoria' : 'Opcional'
  return (
    <View accessibilityLabel={titulo} style={{ gap: space[2] }}>
      {titulo ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={{ ...typeScale.seccion, color: c.text }}>{titulo}</Text>
          <Text style={{ ...typeScale.secundario, color: url ? c.chip.entregado.text : c.textSecondary }}>{estado}</Text>
        </View>
      ) : null}
      {ayuda ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{ayuda}</Text> : null}
      {!url && guia ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{guia}</Text> : null}
      {!url ? <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{SIN_GALERIA}</Text> : null}
      {url ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Image
            source={{ uri: url }}
            accessibilityLabel={`Miniatura de la foto ${que}`}
            style={{ width: 56, height: 72, borderRadius: radii.campo, backgroundColor: c.border }}
          />
          <View style={{ flex: 1 }}>
            <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{`Foto ${que} cargada`}</Text>
            {referencia || sacadaA ? (
              <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>
                {[referencia, sacadaA ? `Sacada a las ${hhmm(sacadaA)}` : null, 'se adjunta a la venta'].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}
      <Button
        label={url ? `Volver a sacar la foto ${que}` : `Sacar foto ${que}`}
        variant={destacada && !url ? 'primario' : 'secundario'}
        size={destacada && !url ? 'xl' : 'md'}
        icon={destacada && !url ? Camera : undefined}
        loading={subiendo}
        onPress={sacar}
      />
      {error ? <Notice tone="peligro">{error}</Notice> : null}
      <CamaraChofer
        visible={camara}
        titulo={titulo ?? `Foto ${que}`}
        subtitulo={[referencia, lugar].filter(Boolean).join(' · ') || undefined}
        guia={guia}
        advertenciaPreview="Revisá que la foto se vea nítida y se lea bien antes de usarla. Si está movida u oscura, tocá Repetir."
        onCerrar={cerrarCamara}
        onFoto={(uri) => void subir(uri)}
      />
    </View>
  )
}
