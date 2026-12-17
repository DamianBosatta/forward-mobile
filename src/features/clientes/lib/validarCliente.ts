import { cuitEsValido } from '@/libs/reglas'
import { EmailDeSocioSchema } from '@/libs/validations/generated/reglas'
import { MENSAJE_FALTA_LOCALIDAD_CLIENTE, OBLIGATORIOS_CLIENTE, faltaLocalidadDelCliente, type CampoObligatorioCliente } from '@/libs/reglas/socios'

export const ERROR_CUIT_REQUERIDO = 'El CUIT es requerido'
export const ERROR_CUIT_INVALIDO = 'Revisá el CUIT: no es válido.'
export const ERROR_RAZON_SOCIAL = 'La razón social es requerida.'
export const ERROR_EMAIL = 'Email inválido'
export const ERROR_SALDO_INICIAL = 'Revisá el saldo inicial: va en pesos, sin signo.'

export type CampoConError = CampoObligatorioCliente | 'cuit' | 'razonSocial' | 'email' | 'saldoInicial' | 'localidad'
export type ErroresDelCliente = Partial<Record<CampoConError, string>>

interface Entrada {
  telefono: string; direccion: string; localidad?: string; razonSocial: string; nombreFantasia: string; nombreContacto: string; cuit: string; email: string
  /** Lo tipeado en saldo inicial no es un monto (vacío sí: es 0). */
  saldoInicialInvalido: boolean
}

/**
 * Lo que la web exige al guardar (buildSocioSchema): en un cliente NUEVO no provisorio, teléfono, dirección, nombre de
 * fantasía, contacto y CUIT; el dígito verificador del CUIT y el formato del email SIEMPRE que haya algo escrito.
 * `cuitEditable` en falso (bloqueado por ser edición de no administrador) lo saca de la cuenta.
 */
export function validarCliente(d: Entrada, { esAltaNueva, altaProvisoria, cuitEditable, razonSocialEditable = true, exigirLocalidad = false }: { esAltaNueva: boolean; altaProvisoria: boolean; cuitEditable: boolean; razonSocialEditable?: boolean; exigirLocalidad?: boolean }): ErroresDelCliente {
  const e: ErroresDelCliente = {}
  if (esAltaNueva && !altaProvisoria) {
    for (const [campo, mensaje] of OBLIGATORIOS_CLIENTE) if (!d[campo].trim()) e[campo] = mensaje
    // The web's alta asks for it too (app-local rule in `alta-socio.ts`, not in OBLIGATORIOS_CLIENTE): the route is built from it.
    if (exigirLocalidad && faltaLocalidadDelCliente({ esCliente: true, esAltaProvisoria: altaProvisoria, localidad: d.localidad })) e.localidad = MENSAJE_FALTA_LOCALIDAD_CLIENTE
  }
  if (cuitEditable) {
    if (d.cuit.trim()) { if (!cuitEsValido(d.cuit)) e.cuit = ERROR_CUIT_INVALIDO }
    else if (esAltaNueva && !altaProvisoria) e.cuit = ERROR_CUIT_REQUERIDO
  }
  // El servidor la exige siempre (también en el alta provisoria): CreateSocioCommandValidator / UpdateSocioCommandValidator.
  if (razonSocialEditable && !d.razonSocial.trim()) e.razonSocial = ERROR_RAZON_SOCIAL
  if (d.email.trim() && !EmailDeSocioSchema.safeParse(d.email.trim()).success) e.email = ERROR_EMAIL
  if (d.saldoInicialInvalido) e.saldoInicial = ERROR_SALDO_INICIAL
  return e
}
