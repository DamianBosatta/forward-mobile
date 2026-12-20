import React from 'react'
import { View } from 'react-native'
import { space, useColors } from '@/libs/theme'
import { Button, Field } from '@/core/ui/fw'
import type { MedioDePago } from '../api/cobros'
import type { OtroMedio } from '../lib/cobro'
import { entraAlAcreditarse } from '../lib/mediosOperables'
import { DestinoDelCobro } from './DestinoDelCobro'
import { ElegirChip } from './ElegirChip'

interface Props {
  medios: MedioDePago[]
  valor: OtroMedio[]
  /** Recibe un cambio sobre las líneas vigentes: la foto llega después de subir y no pisa lo tipeado mientras tanto. */
  onCambio: (cambio: (otros: OtroMedio[]) => OtroMedio[]) => void
  disabled?: boolean
  /** Una foto de comprobante empezó (true) o terminó (false) de subir. */
  onSubiendo: (subiendo: boolean) => void
}

const vacio = (): OtroMedio => ({ medioPagoId: null, monto: '', esCheque: false, requiereCaja: false, cuentaPropiaId: null, comprobanteUrl: null })

/**
 * Cobro combinado (lámina ResCobro, "¿Cómo te pagó? Podés combinar"): los medios que se suman al primero,
 * cada uno con su monto. El primer medio es el de siempre ("Medio" y "Monto"); estos son el 2, el 3...
 * Cada uno con su cuenta donde entró y la foto de su comprobante, como el primero (sin elegir, el servidor usa la del medio).
 */
export function OtrosMediosDelCobro({ medios, valor, onCambio, disabled, onSubiendo }: Props) {
  const c = useColors()
  const cambiar = (i: number, cambio: Partial<OtroMedio>) => onCambio(otros => otros.map((o, j) => (j === i ? { ...o, ...cambio } : o)))
  const opciones = medios.filter(m => m.activo && m.id).map(m => ({ id: m.id!, label: m.nombre ?? '' }))

  return (
    <>
      {valor.map((o, i) => {
        const n = i + 2
        const medio = medios.find(m => m.id === o.medioPagoId)
        return (
          <View key={i} style={{ gap: space[2], paddingTop: space[3] }}>
            <ElegirChip
              titulo={`Medio ${n}`}
              opciones={opciones}
              valor={o.medioPagoId}
              onCambio={id => {
                const m = medios.find(x => x.id === id)
                // Otro medio, otra cuenta: la elegida para el anterior no se arrastra (como en la primera línea).
                // Este formulario es solo de cobro a un cliente (`RegistrarCobro`).
                cambiar(i, { medioPagoId: id, esCheque: !!m?.esCheque, requiereCaja: !!m?.requiereCaja, entraAlAcreditarse: entraAlAcreditarse(m, 'cliente'), cuentaPropiaId: null })
              }}
            />
            <Field label={`Monto del medio ${n}`} value={o.monto} onChangeText={v => cambiar(i, { monto: v })} keyboardType="decimal-pad" alignRight />
            {medio && !o.requiereCaja && !o.esCheque ? (
              <DestinoDelCobro
                medio={medio}
                cuentaPropiaId={o.cuentaPropiaId ?? null}
                comprobanteUrl={o.comprobanteUrl ?? null}
                onCuenta={id => cambiar(i, { cuentaPropiaId: id })}
                onComprobante={u => cambiar(i, { comprobanteUrl: u })}
                onSubiendo={onSubiendo}
                tituloCuenta={`Cuenta donde entró (medio ${n})`}
                queFoto={`del comprobante del medio ${n}`}
                conCuenta={!entraAlAcreditarse(medio, 'cliente')}
              />
            ) : null}
            <Button label={`Quitar el medio ${n}`} variant="secundario" disabled={disabled} onPress={() => onCambio(otros => otros.filter((_, j) => j !== i))} />
          </View>
        )
      })}
      <Button label="Otro medio" variant="secundario" disabled={disabled} onPress={() => onCambio(otros => [...otros, vacio()])} />
    </>
  )
}
