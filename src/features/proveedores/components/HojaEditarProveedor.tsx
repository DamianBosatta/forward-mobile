import React, { useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { usePermissions } from '@/core/auth/RequirePermission'
import { useCambiosSinGuardar } from '@/core/hooks/useCambiosSinGuardar'
import { useToast } from '@/core/ui/Toast'
import { Notice } from '@/core/ui/fw'
import { CONDICIONES_IVA, TIPOS_PAGO } from '@/core/utils/cliente'
import { AvisoOtraPersonaLoCambio } from '@/features/socios/components/AvisoOtraPersonaLoCambio'
import { CampoDeSocio } from '@/features/socios/components/CampoDeSocio'
import { BLOQUES_DE_EDICION, ElegirQueCambiar, SIN_PERMISO_PARA_EDITAR, faltaCorregir, type BloqueDeEdicion } from '@/features/socios/components/ElegirQueCambiar'
import { FilaBloqueada } from '@/features/socios/components/FilaBloqueada'
import { HojaDeEdicion } from '@/features/socios/components/HojaDeEdicion'
import { OpcionesRadio } from '@/features/socios/components/OpcionesRadio'
import type { PasoDeEdicion } from '@/features/socios/lib/edicion'
import { useSigueAbierta } from '@/features/socios/lib/useSigueAbierta'
import { useProveedorForm, type PuntoConErrorProveedor } from '../hooks/useProveedorForm'
import { AVISO_CAMPOS_SENSIBLES_PROVEEDOR } from '../lib/proveedor'

export interface HojaEditarProveedorProps {
  id: string
  /** `null`: cerrada (y no se pide nada al servidor). */
  paso: PasoDeEdicion | null
  onClose: () => void
}

/** En qué hoja se corrige cada punto con error; `null`: solo en el formulario completo. */
const DONDE: Record<PuntoConErrorProveedor, { dato: string; bloque: BloqueDeEdicion | null }> = {
  razonSocial: { dato: 'la razón social', bloque: 'fiscales' },
  cuit: { dato: 'el CUIT', bloque: 'fiscales' },
  pago: { dato: 'la condición de pago', bloque: 'pago' },
  email: { dato: 'el email', bloque: 'contacto' },
  franja: { dato: 'la franja de entrega', bloque: null },
}

const BLOQUES: BloqueDeEdicion[] = ['contacto', 'direccion', 'fiscales', 'pago']

/** Editar un proveedor de a un bloque. El cuerpo del guardado lo arma `useProveedorForm`, el mismo del formulario completo. */
export function HojaEditarProveedor({ id, paso, onClose }: HojaEditarProveedorProps): React.ReactElement | null {
  return paso ? <Contenido id={id} paso={paso} onClose={onClose} /> : null
}

function Contenido({ id, paso, onClose }: { id: string; paso: PasoDeEdicion; onClose: () => void }) {
  const router = useRouter()
  const toast = useToast()
  const { canUpdate } = usePermissions()
  const [elegido, setElegido] = useState<BloqueDeEdicion | null>(null)
  const [afuera, setAfuera] = useState<PuntoConErrorProveedor | null>(null)
  const [puntoConError, setPuntoConError] = useState<PuntoConErrorProveedor | null>(null)
  const soltarRef = useRef<() => void>(() => undefined)
  const bloque = paso === 'elegir' ? elegido : paso
  const abierta = useSigueAbierta()

  const form = useProveedorForm(id, () => {
    toast.show('Proveedor actualizado', 'success')
    // Un guardado que esperaba señal termina con la hoja ya cerrada: ahí no hay nada que cerrar.
    if (!abierta.current) return
    soltarRef.current()
    onClose()
  }, { bloque: bloque ?? 'elegir', alFallar: mensaje => { if (!abierta.current) toast.show(mensaje, 'error') } })
  const { datos, cambiar, bloqueo, guardado } = form
  const { soltar, atras } = useCambiosSinGuardar(datos, { listo: !form.cargando && !form.errorDeCarga, enVentana: true })
  soltarRef.current = soltar

  const puedeEditar = guardado?.puedeEditar === true && canUpdate('MOD_PROVEEDORES')

  const marcar = async (intento: Promise<PuntoConErrorProveedor | undefined>) => {
    setAfuera(null)
    setPuntoConError(null)
    const punto = await intento
    setPuntoConError(punto ?? null)
    if (punto && DONDE[punto].bloque !== bloque) setAfuera(punto)
  }
  // El email se marca en su campo, no otra vez al pie.
  const errorDeEmail = puntoConError === 'email' && bloque === 'contacto' ? form.error : null
  const todos = () => {
    onClose()
    router.push({ pathname: '/(tabs)/proveedores/nuevo', params: { id } })
  }

  return (
    <HojaDeEdicion
      titulo={bloque ? BLOQUES_DE_EDICION[bloque].titulo : '¿Qué querés cambiar?'}
      subtitulo={guardado?.razonSocial?.trim() || undefined}
      // En espera el cambio ya está mandado a guardar: se cierra sin preguntar.
      onCerrar={() => { if (form.enPausa) onClose(); else if (!form.guardando) atras(onClose) }}
      cargando={form.cargando}
      errorDeCarga={form.errorDeCarga}
      onReintentar={form.reintentar}
      onGuardar={bloque && (form.cargando || puedeEditar) ? () => marcar(form.guardar()) : undefined}
      guardando={form.guardando}
      enPausa={form.enPausa}
      sinConexion={form.sinConexion}
    >
      {!puedeEditar ? <Notice tone="info">{SIN_PERMISO_PARA_EDITAR}</Notice> : null}
      {puedeEditar && !bloque ? <ElegirQueCambiar bloques={BLOQUES} onElegir={setElegido} onTodos={todos} /> : null}

      {puedeEditar && bloque === 'contacto' ? (
        <>
          <CampoDeSocio label="Teléfono" value={datos.telefono} onChangeText={v => cambiar('telefono', v)} keyboardType="phone-pad" placeholder="11 4555-0000" />
          <CampoDeSocio label="Persona de contacto" maxLength={160} value={datos.nombreContacto} onChangeText={v => cambiar('nombreContacto', v)} />
          <CampoDeSocio label="Email" value={datos.email} onChangeText={v => cambiar('email', v)} keyboardType="email-address" autoCapitalize="none" placeholder="opcional" error={errorDeEmail ?? undefined} />
        </>
      ) : null}

      {puedeEditar && bloque === 'direccion' ? (
        <>
          {bloqueo.direccion ? (
            <FilaBloqueada etiqueta="Dirección" valor={datos.direccion.trim() || '—'} razon="La dirección la cambia un administrador." />
          ) : (
            <CampoDeSocio label="Dirección" value={datos.direccion} onChangeText={v => cambiar('direccion', v)} />
          )}
          <CampoDeSocio label="Localidad" maxLength={100} value={datos.localidad} onChangeText={v => cambiar('localidad', v)} placeholder="Barrio o localidad" />
        </>
      ) : null}

      {puedeEditar && bloque === 'fiscales' ? (
        <>
          {bloqueo.razonSocial || bloqueo.cuit ? <Notice tone="info">{AVISO_CAMPOS_SENSIBLES_PROVEEDOR}</Notice> : null}
          {bloqueo.razonSocial ? (
            <FilaBloqueada etiqueta="Razón social" valor={datos.razonSocial.trim() || '—'} />
          ) : (
            <CampoDeSocio label="Razón social" value={datos.razonSocial} onChangeText={v => cambiar('razonSocial', v)} placeholder="Como figura en ARCA" />
          )}
          {bloqueo.cuit ? (
            <FilaBloqueada etiqueta="CUIT" valor={datos.cuit.trim() || '—'} />
          ) : (
            <CampoDeSocio label="CUIT" value={datos.cuit} onChangeText={v => cambiar('cuit', v)} keyboardType="number-pad" />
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

      {puedeEditar && bloque === 'pago' ? (
        <>
          <OpcionesRadio enPastilla titulo="Condición de pago" opciones={TIPOS_PAGO} valor={datos.tipoPago} onChange={v => cambiar('tipoPago', v)} />
          {datos.tipoPago !== 'Contado' ? (
            <CampoDeSocio label={datos.tipoPago === 'DiaFijoDelMes' ? 'Día del mes' : 'Días'} value={datos.plazo} onChangeText={v => cambiar('plazo', v.replace(/\D/g, ''))} keyboardType="number-pad" />
          ) : null}
        </>
      ) : null}

      {afuera ? <Notice tone="peligro">{faltaCorregir(DONDE[afuera].dato, DONDE[afuera].bloque)}</Notice> : null}
      {form.error && !errorDeEmail && !(afuera === 'email') ? <Notice tone="peligro">{form.error}</Notice> : null}
      <AvisoOtraPersonaLoCambio campos={form.conflicto} onElegir={elegidos => { void marcar(form.resolver(elegidos)) }} onCerrar={form.cerrarConflicto} />
    </HojaDeEdicion>
  )
}
