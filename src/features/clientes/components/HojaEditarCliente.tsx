import React, { useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { usePermissions } from '@/core/auth/RequirePermission'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import { useToast } from '@/core/ui/Toast'
import { Notice } from '@/core/ui/fw'
import { CONDICIONES_IVA } from '@/core/utils/cliente'
import { AvisoOtraPersonaLoCambio } from '@/features/socios/components/AvisoOtraPersonaLoCambio'
import { CampoDeSocio } from '@/features/socios/components/CampoDeSocio'
import { BLOQUES_DE_EDICION, ElegirQueCambiar, SIN_PERMISO_PARA_EDITAR, faltaCorregir, type BloqueDeEdicion } from '@/features/socios/components/ElegirQueCambiar'
import { FilaBloqueada } from '@/features/socios/components/FilaBloqueada'
import { HojaDeEdicion } from '@/features/socios/components/HojaDeEdicion'
import { OpcionesRadio } from '@/features/socios/components/OpcionesRadio'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'
import { useSigueAbierta } from '@/features/socios/lib/useSigueAbierta'
import { DATOS_INVALIDOS, useClienteForm, type PuntoConError } from '../hooks/useClienteForm'
import { AVISO_CAMPOS_SENSIBLES } from './ClienteForm'
import { CondicionesPagoClienteEditor } from './CondicionesPagoClienteEditor'
import { HorarioEntregaEditor } from './HorarioEntregaEditor'

export interface HojaEditarClienteProps {
  id: string
  /** `null`: cerrada (y no se pide nada al servidor). */
  paso: PasoDeEdicion | null
  onClose: () => void
}

/** En qué hoja se corrige cada punto con error; `null`: solo en el formulario completo. */
const DONDE: Record<PuntoConError, { dato: string; bloque: BloqueDeEdicion | null }> = {
  direccion: { dato: 'la dirección', bloque: 'direccion' },
  localidad: { dato: 'la localidad', bloque: 'direccion' },
  horario: { dato: 'el horario de entrega', bloque: 'direccion' },
  nombreContacto: { dato: 'la persona de contacto', bloque: 'contacto' },
  telefono: { dato: 'el teléfono', bloque: 'contacto' },
  email: { dato: 'el email', bloque: 'contacto' },
  cuit: { dato: 'el CUIT', bloque: 'fiscales' },
  razonSocial: { dato: 'la razón social', bloque: 'fiscales' },
  condiciones: { dato: 'las condiciones de pago', bloque: 'pago' },
  tope: { dato: 'el tope de crédito', bloque: 'pago' },
  nombreFantasia: { dato: 'el nombre del local', bloque: null },
  saldoInicial: { dato: 'el saldo inicial', bloque: null },
}

/** Editar un cliente de a un bloque. El cuerpo del guardado lo arma `useClienteForm`, el mismo del formulario completo. */
export function HojaEditarCliente({ id, paso, onClose }: HojaEditarClienteProps): React.ReactElement | null {
  return paso ? <Contenido id={id} paso={paso} onClose={onClose} /> : null
}

function Contenido({ id, paso, onClose }: { id: string; paso: PasoDeEdicion; onClose: () => void }) {
  const router = useRouter()
  const toast = useToast()
  const { canUpdate } = usePermissions()
  const [elegido, setElegido] = useState<BloqueDeEdicion | null>(null)
  const [afuera, setAfuera] = useState<PuntoConError | null>(null)
  const soltarRef = useRef<() => void>(() => undefined)
  const bloque = paso === 'elegir' ? elegido : paso
  const abierta = useSigueAbierta()

  const form = useClienteForm(id, () => {
    toast.show('Cliente actualizado', 'success')
    // Un guardado que esperaba señal termina con la hoja ya cerrada: ahí no hay nada que cerrar.
    if (!abierta.current) return
    soltarRef.current()
    onClose()
  }, { alFallar: mensaje => { if (!abierta.current) toast.show(mensaje, 'error') } })
  const { datos, cambiar, bloqueo, errores, guardado } = form
  const { soltar, atras } = useCambiosSinGuardar(datos, { listo: !form.cargando && !form.errorDeCarga, enVentana: true })
  soltarRef.current = soltar

  const puedeEditar = guardado?.puedeEditar === true && canUpdate('MOD_CLIENTES')
  const permitidos: BloqueDeEdicion[] = !puedeEditar
    ? []
    : ['contacto', 'direccion', 'fiscales', ...(form.puedeEditarCondiciones || form.puedeCambiarPago ? ['pago' as const] : [])]
  const abierto = bloque && permitidos.includes(bloque) ? bloque : null

  const marcar = async (intento: Promise<PuntoConError | undefined>) => {
    setAfuera(null)
    const punto = await intento
    if (punto && DONDE[punto].bloque !== bloque) setAfuera(punto)
  }
  const todos = () => {
    onClose()
    router.push({ pathname: '/(tabs)/socios/nuevo', params: { id } })
  }

  return (
    <HojaDeEdicion
      titulo={bloque ? BLOQUES_DE_EDICION[bloque].titulo : '¿Qué querés cambiar?'}
      subtitulo={guardado?.direccion?.trim() || undefined}
      // En espera el cambio ya está mandado a guardar: se cierra sin preguntar.
      onCerrar={() => { if (form.enPausa) onClose(); else if (!form.guardando) atras(onClose) }}
      cargando={form.cargando}
      errorDeCarga={form.errorDeCarga}
      onReintentar={form.reintentar}
      onGuardar={bloque && (form.cargando || abierto) ? () => marcar(form.guardar()) : undefined}
      guardando={form.guardando}
      enPausa={form.enPausa}
      sinConexion={form.sinConexion}
    >
      {!bloque && puedeEditar ? <ElegirQueCambiar bloques={permitidos} onElegir={setElegido} onTodos={todos} /> : null}
      {(bloque ? !abierto : !puedeEditar) ? <Notice tone="info">{SIN_PERMISO_PARA_EDITAR}</Notice> : null}

      {abierto === 'contacto' ? (
        <>
          <CampoDeSocio label="Teléfono" value={datos.telefono} onChangeText={v => cambiar('telefono', v)} keyboardType="phone-pad" placeholder="221 555-0123" error={errores.telefono} />
          <CampoDeSocio label="Persona de contacto" maxLength={160} value={datos.nombreContacto} onChangeText={v => cambiar('nombreContacto', v)} help="A quién preguntar al llegar." error={errores.nombreContacto} />
          <CampoDeSocio label="Email" value={datos.email} onChangeText={v => cambiar('email', v)} keyboardType="email-address" autoCapitalize="none" placeholder="opcional" error={errores.email} />
        </>
      ) : null}

      {abierto === 'direccion' ? (
        <>
          {bloqueo.direccion ? (
            <>
              <Notice tone="info">{AVISO_CAMPOS_SENSIBLES}</Notice>
              <FilaBloqueada etiqueta="Dirección de entrega" valor={datos.direccion.trim() || '—'} />
            </>
          ) : (
            <CampoDeSocio label="Dirección de entrega" value={datos.direccion} onChangeText={v => cambiar('direccion', v)} help="Es como lo van a encontrar los vendedores y el chofer." error={errores.direccion} />
          )}
          <CampoDeSocio label="Localidad (para armar el recorrido)" maxLength={100} value={datos.localidad} onChangeText={v => cambiar('localidad', v)} placeholder="Barrio o localidad" />
          <HorarioEntregaEditor filas={datos.horario} onChange={v => cambiar('horario', v)} mostrarErrores={form.intentoGuardar} />
        </>
      ) : null}

      {abierto === 'fiscales' ? (
        <>
          {bloqueo.razonSocial || bloqueo.cuit ? <Notice tone="info">{AVISO_CAMPOS_SENSIBLES}</Notice> : null}
          {bloqueo.razonSocial ? (
            <FilaBloqueada etiqueta="Razón social" valor={datos.razonSocial.trim() || '—'} />
          ) : (
            <CampoDeSocio label="Razón social" value={datos.razonSocial} onChangeText={v => cambiar('razonSocial', v)} placeholder="Como figura en ARCA" error={errores.razonSocial} />
          )}
          {bloqueo.cuit ? (
            <FilaBloqueada etiqueta="CUIT" valor={datos.cuit.trim() || '—'} />
          ) : (
            <CampoDeSocio label="CUIT" value={datos.cuit} onChangeText={v => cambiar('cuit', v)} keyboardType="number-pad" error={errores.cuit} />
          )}
          <OpcionesRadio
            enPastilla
            titulo="Condición frente al IVA"
            opciones={CONDICIONES_IVA.map(v => ({ value: v, label: v }))}
            valor={datos.condicionIva}
            onChange={v => cambiar('condicionIva', v)}
          />
        </>
      ) : null}

      {abierto === 'pago' ? (
        <>
          <CondicionesPagoClienteEditor filas={datos.condiciones} onChange={v => cambiar('condiciones', v)} soloLectura={!form.puedeEditarCondiciones} errores={form.erroresCondiciones} />
          {form.puedeCambiarPago ? (
            <CampoDeSocio label="Tope de crédito" value={datos.tope} onChangeText={v => cambiar('tope', v)} keyboardType="decimal-pad" help="En pesos. Vacío: sin tope." />
          ) : null}
        </>
      ) : null}

      {afuera ? <Notice tone="peligro">{faltaCorregir(DONDE[afuera].dato, DONDE[afuera].bloque)}</Notice> : null}
      {form.error && !(afuera && form.error === DATOS_INVALIDOS) ? <Notice tone="peligro">{form.error}</Notice> : null}
      <AvisoOtraPersonaLoCambio campos={form.conflicto} onElegir={elegidos => { void marcar(form.resolver(elegidos)) }} onCerrar={form.cerrarConflicto} />
    </HojaDeEdicion>
  )
}
