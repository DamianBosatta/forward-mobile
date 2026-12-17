import type { TipoSocio } from './tipos'

export type { TipoSocio }

export const PASOS_CLIENTE = ['quien', 'entrega', 'contacto', 'revisar'] as const
export const PASOS_PROVEEDOR = ['quien', 'contacto', 'revisar'] as const
export type PasoDelAlta = (typeof PASOS_CLIENTE)[number]

export const pasosDe = (tipo: TipoSocio): readonly PasoDelAlta[] => (tipo === 'cliente' ? PASOS_CLIENTE : PASOS_PROVEEDOR)

/**
 * Days the backend gives a provisional client before deactivating it. A second copy of the backend constant
 * (the web keeps its own in `core/domain/plazo-provisorio.ts`): both read it from the same place once it lands in @forward/reglas.
 */
export const DIAS_DE_GRACIA_PROVISORIO = 30

/** IVA pills: the first one leaves the condition unset ("se pide al facturar"). */
export const OPCIONES_IVA: { value: string; label: string }[] = [
  { value: '', label: 'Lo defino al facturar' },
  { value: 'Responsable Inscripto', label: 'Responsable inscripto' },
  { value: 'Monotributista', label: 'Monotributista' },
  { value: 'Exento', label: 'Exento' },
  { value: 'Consumidor Final', label: 'Consumidor final' },
]

export const textoDeIva = (valor: string) => OPCIONES_IVA.find(o => o.value === valor)?.label ?? valor


export const TITULOS: Record<PasoDelAlta, { titulo: string; subtitulo: string }> = {
  quien: { titulo: '¿Quién es?', subtitulo: 'Los datos de la constancia de ARCA.' },
  entrega: { titulo: '¿Dónde entregamos?', subtitulo: 'Esta es la dirección principal. Podés sumar más.' },
  contacto: { titulo: '¿Con quién hablamos?', subtitulo: 'Para coordinar la entrega.' },
  revisar: { titulo: 'Revisá y guardá', subtitulo: 'Si algo no está bien, tocá Editar.' },
}
export const SUBTITULO_QUIEN_PROVEEDOR = 'Los datos de la constancia de ARCA y cómo se le compra.'
export const TITULO_CONTACTO_PROVEEDOR = { titulo: 'Contacto y dirección', subtitulo: 'Nada de esto es obligatorio: lo podés completar después.' }

export const textoProvisorio = (dias: number) =>
  `Se guarda solo con la razón social. Tenés ${dias} días para completar el CUIT, la dirección y el contacto, o el cliente se desactiva solo.`

export const avisoCuitYaCargado = (tipo: TipoSocio, razonSocial: string, mismoLado: boolean) =>
  mismoLado
    ? `Ya existe ${tipo === 'cliente' ? 'un cliente' : 'un proveedor'} con este CUIT: ${razonSocial}. ${tipo === 'cliente' ? 'Si es otro local, sumale la dirección desde su ficha.' : 'Abrí su ficha en vez de cargarlo de nuevo.'}`
    : `Este CUIT ya está cargado como ${tipo === 'cliente' ? 'proveedor' : 'cliente'}: ${razonSocial}. Podés darlo de alta igual de este lado.`
