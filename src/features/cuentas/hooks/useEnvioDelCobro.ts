import { useState } from 'react'
import { esError } from '@/core/api/errores'
import { crearIntento } from '@/core/utils/idempotencia'
import { exigirJornada } from '@/features/jornada/lib/exigirJornada'
import { claveDeOtroSocio, useCajaDelCobro, useRegistrarCobro, type CobroRegistrado } from '../api/cobros'
import { armarCobro, entraACaja, type FormCobro } from '../lib/cobro'
import type { Contraparte } from '../lib/contraparte'

/**
 * Una clave por cobro en curso de cada socio o proveedor, guardada en el MMKV del teléfono por usuario
 * (`crearIntento('cobro')`, MF-01): salir de la pantalla, o cerrar la app, tras un corte y volver a cobrar reenvía la
 * misma clave, así que si el servidor sí había grabado el cobro no lo carga dos veces. La huella es la contraparte, no
 * el cuerpo: editar el formulario (o volver a cargarlo con otro monto) no cambia la clave (ver abajo). Al confirmarse
 * el cobro, o al pedir «otro cobro», se descarta; lo que nadie confirmó vence a las 24 h de creada la clave.
 */
const intentoCobro = crearIntento('cobro')
const huellaDelCobro = (socioId: string, contraparte: Contraparte) => ({ socioId, contraparte })

/**
 * El envío de un cobro, compartido por el formulario de siempre (`RegistrarCobro`) y el cobro en pasos
 * (`CobroEnPasos`): la clave de idempotencia, la caja del depósito de la sesión y el POST.
 *
 * Una clave por cobro, la misma en cada reintento (tocar de nuevo tras un corte no lo carga dos veces);
 * «Registrar otro cobro» (`reiniciar`) arranca otra. Un cobro duplicado es peor que perder una edición: se edite
 * lo que se edite del formulario (monto, medio, cheque, referencia), con la pantalla abierta o al volver a entrar, la
 * clave NO cambia, y si el cobro anterior sí se había grabado el servidor lo dice con un 409 y lo nuevo no se guarda.
 * Solo se cambia si el servidor dice que la clave era de otro socio o de un cobro anulado: con esa clave no se
 * graba nada nunca más, así que guardarla solo trabaría los cobros a esa contraparte.
 *
 * El efectivo entra a la caja del depósito de la sesión, como en la web (`useCajaDelCobro`): no se elige caja. Sin
 * esa caja abierta, sin saber todavía si lo está o con un error al pedirla, no se cobra en efectivo (la web tampoco).
 *
 * `pedirCajas`: pide la caja aunque ninguna línea del formulario entre a caja todavía (el medio que se está
 * cargando sí entra). `contraparte`: el pago a un proveedor manda el mismo POST (ver `armarCobro`); su efectivo
 * sale de la caja del depósito de la sesión, que sin CAP_VER_TODOS_LOS_DEPOSITOS es siempre el propio (como la web).
 */
export function useEnvioDelCobro(socioId: string, f: FormCobro, pedirCajas = false, contraparte: Contraparte = 'cliente') {
  const registrar = useRegistrarCobro()
  // Con el cobro combinado, cualquiera de las líneas puede ser efectivo.
  const conCaja = entraACaja(f)
  const cajaDelCobro = useCajaDelCobro(conCaja || pedirCajas)
  const { caja } = cajaDelCobro
  const [aviso, setAviso] = useState<string | null>(null)
  const [cobro, setCobro] = useState<CobroRegistrado | null>(null)

  // Con caja: sin respuesta todavía, con error (aunque haya datos viejos) o sin la caja abierta, no se cobra.
  const sinCajaUtil = conCaja && (!caja.isSuccess || !!caja.error || !caja.data?.abierta)

  const enviar = (subiendo: boolean) => {
    if (registrar.isPending || subiendo) return
    // Cobrar pide la jornada iniciada (S1); pagarle a un proveedor, no.
    if (contraparte !== 'proveedor' && !exigirJornada()) return
    // Con caja, sin la caja del depósito de la sesión abierta no se manda (como la web).
    if (sinCajaUtil) return
    const depositoId = conCaja ? cajaDelCobro.depositoId : null
    const r = armarCobro(socioId, { ...f, depositoId }, undefined, contraparte)
    if ('error' in r) return setAviso(r.error)
    setAviso(null)
    // La clave sale después de validar: un formulario inválido no guarda una clave ni arranca sus 24 h.
    const huella = huellaDelCobro(socioId, contraparte)
    registrar.mutate({ ...r.payload, claveIdempotencia: intentoCobro.paraCuerpo(huella) }, {
      onSuccess: respuesta => { intentoCobro.terminar(huella); setCobro(respuesta) },
      onError: e => {
        if (claveDeOtroSocio(e) || esError(e, 'ClaveIdempotenciaDePagoAnulado')) intentoCobro.terminar(huella)
      },
    })
  }

  /** Otro cobro: otra clave, sin el registrado ni el error del anterior. */
  const reiniciar = () => {
    setCobro(null)
    setAviso(null)
    intentoCobro.terminar(huellaDelCobro(socioId, contraparte))
    registrar.reset()
  }

  return { registrar, cajaDelCobro, conCaja, sinCajaUtil, aviso, setAviso, cobro, enviar, reiniciar }
}
