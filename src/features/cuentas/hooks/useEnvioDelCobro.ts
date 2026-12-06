import { useRef, useState } from 'react'
import { crearIntento } from '@/core/utils/idempotencia'
import { claveDeOtroSocio, useCajaDelCobro, useRegistrarCobro, type CobroRegistrado } from '../api/cobros'
import { armarCobro, entraACaja, type CobroPayload, type FormCobro } from '../lib/cobro'
import type { Contraparte } from '../lib/contraparte'

/**
 * Las claves de los cobros sin confirmar, guardadas en el MMKV del teléfono por usuario (`crearIntento('cobro')`, MF-01):
 * si la app se cierra con el POST en vuelo, volver a mandar EL MISMO cobro sale con la misma clave y el servidor no lo
 * carga dos veces. La huella es el cobro (socio, contraparte, montos de cada línea e imputaciones): otro cobro al mismo
 * socio, aunque sea un rato después, es otra operación y sale con otra clave. Al confirmarse, o al pedir «otro cobro»,
 * se descarta; lo que nadie confirmó vence a las 24 h.
 */
const intentoCobro = crearIntento('cobro')
const huellaDelCobro = (socioId: string, contraparte: Contraparte, p: CobroPayload) => ({
  socioId,
  contraparte,
  lineas: p.lineas.map(l => ({ medioPagoId: l.medioPagoId, monto: l.monto })),
  imputaciones: p.imputaciones ?? null,
})
type Huella = ReturnType<typeof huellaDelCobro>
/**
 * El intento en curso en esta pantalla: la clave del primer envío y cada huella que salió con ella (la del primer envío
 * y las de los reenvíos editados, todas guardadas en el teléfono apuntando a esa clave).
 */
interface EnCurso { socioId: string; contraparte: Contraparte; huellas: Huella[]; clave: string }

/**
 * El envío de un cobro, compartido por el formulario de siempre (`RegistrarCobro`) y el cobro en pasos
 * (`CobroEnPasos`): la clave de idempotencia, la caja del depósito de la sesión y el POST.
 *
 * Una clave por cobro, la misma en cada reintento (tocar de nuevo tras un corte no lo carga dos veces);
 * «Registrar otro cobro» (`reiniciar`) arranca otra. Un cobro duplicado es peor que perder una edición: con la pantalla
 * abierta, se edite lo que se edite del formulario después del primer envío (monto, medio, cheque, referencia) la clave
 * NO cambia, y si el cobro anterior sí se había grabado el servidor lo dice con un 409 y lo nuevo no se guarda. Solo se
 * cambia si el servidor dice que la clave era de otro socio. Al volver a entrar (o tras cerrar la app), la clave
 * guardada solo se reusa para el mismo cobro (ver `huellaDelCobro`).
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

  const enCurso = useRef<EnCurso | null>(null)
  /** Descarta la clave del intento en curso: lo próximo es otro cobro. */
  const terminarIntento = () => {
    enCurso.current?.huellas.forEach(h => intentoCobro.terminar(h))
    enCurso.current = null
  }

  const enviar = (subiendo: boolean) => {
    if (registrar.isPending || subiendo) return
    // Con caja, sin la caja del depósito de la sesión abierta no se manda (como la web).
    if (sinCajaUtil) return
    const depositoId = conCaja ? cajaDelCobro.depositoId : null
    const r = armarCobro(socioId, { ...f, depositoId }, undefined, contraparte)
    if ('error' in r) return setAviso(r.error)
    setAviso(null)
    const previo = enCurso.current
    const huella = huellaDelCobro(socioId, contraparte, r.payload)
    const mismo = previo && previo.socioId === socioId && previo.contraparte === contraparte
    let intento: EnCurso
    if (!mismo) intento = { socioId, contraparte, huellas: [huella], clave: intentoCobro.paraCuerpo(huella) }
    else if (previo.huellas.some(h => JSON.stringify(h) === JSON.stringify(huella))) intento = previo
    else {
      // Reenvío editado con la clave del primero: el servidor puede grabarlo con ella, así que su huella también la
      // guarda en el teléfono ANTES del POST (si la app muere ahora, al volver este cobro repite la clave; MF-01).
      intentoCobro.asociar(huella, previo.clave)
      intento = { ...previo, huellas: [...previo.huellas, huella] }
    }
    enCurso.current = intento
    registrar.mutate({ ...r.payload, claveIdempotencia: intento.clave }, {
      onSuccess: respuesta => { terminarIntento(); setCobro(respuesta) },
      onError: e => { if (claveDeOtroSocio(e)) terminarIntento() },
    })
  }

  /** Otro cobro: otra clave, sin el registrado ni el error del anterior. */
  const reiniciar = () => {
    setCobro(null)
    setAviso(null)
    terminarIntento()
    registrar.reset()
  }

  return { registrar, cajaDelCobro, conCaja, sinCajaUtil, aviso, setAviso, cobro, enviar, reiniciar }
}
