/**
 * Reglas entre campos (`Must`/`When`) que el contrato OpenAPI no puede publicar (L-23).
 *
 * Cada una reusa el esquema generado desde el contrato y suma solo lo que el esquema no dice.
 * La fuente de cada regla es un fixture de `Forward-Api/contrato/reglas/*.json`; el test de
 * paridad (`paridad.test.ts`) mantiene web y backend dando el mismo veredicto.
 */
import {
  MONEDAS_PERMITIDAS,
  cuitEsValido,
  esCantidadEnteraSiEsBulto,
  mensajeDeEscala,
  tieneComoMuchoDosDecimales,
  DIGITOS_ENTEROS_DE_DINERO,
} from '@forward/reglas'
import { z } from 'zod'

import {
  AbrirCajaCommandSchema,
  AutorizarVentaCommandSchema,
  ArquearCajaQuerySchema,
  CompraDetalleDtoSchema,
  ComprobanteCompraInputSchema,
  CreateProductoCommandSchema,
  CreateSocioCommandSchema,
  CreateVentaCommandSchema,
  RegistrarGastoCommandSchema,
  RegistrarMovimientoEntreCuentasCommandSchema,
  RegistrarPagoCommandSchema,
} from '../generated/esquemas'

// Las reglas puras (CUIT, escala de dinero, monedas, bulto) viven en @forward/reglas (C-022).
export { MONEDAS_PERMITIDAS, esCantidadEnteraSiEsBulto, DIGITOS_ENTEROS_DE_DINERO }

/** autorizar-venta/razon-no-blanca y autorizar-venta/descuento-adicional-dos-decimales */
export const AutorizarVentaConReglasSchema = AutorizarVentaCommandSchema.superRefine((v, ctx) => {
  if (typeof v.razon === 'string' && v.razon.trim() === '') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['razon'],
      message: 'La razón no puede ser solo espacios',
    })
  }
  const d = v.descuentoAdicionalPorcentaje
  if (typeof d === 'number') {
    if (d <= 0 || d > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['descuentoAdicionalPorcentaje'],
        message: 'El descuento adicional debe ser mayor a 0 y a lo sumo 100',
      })
    } else if (!tieneComoMuchoDosDecimales(d)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['descuentoAdicionalPorcentaje'],
        message: 'El descuento adicional admite hasta 2 decimales',
      })
    }
  }
})

/** compra/detalle-cantidad-entera-por-bulto: la cantidad confirmada es mayor a 0. */
export const CantidadDeCompraSchema = z.number().gt(0, 'La cantidad debe ser mayor a 0')

/**
 * compra/detalle-costo-positivo: el contrato publica min 0 (el borrador admite 0); el alta pide mayor a 0.
 * QA M1: admite hasta 4 decimales (el servidor rechaza más con `CostScale`); los totales siguen en 2.
 * Un número con a lo sumo 4 decimales, multiplicado por 100, tiene a lo sumo 2: se reusa la misma
 * tolerancia de punto flotante de `tieneComoMuchoDosDecimales`.
 */
export const CostoUnitarioDeCompraSchema = z
  .number()
  .gt(0, 'El costo unitario debe ser mayor a 0')
  .refine((n) => tieneComoMuchoDosDecimales(n * 100), 'El costo unitario admite hasta 4 decimales')

/** caja/abrir-moneda-ars-usd y caja/cerrar-moneda-ars-usd: ARS o USD, en mayúsculas. */
export const MonedaPermitidaSchema = z.enum(MONEDAS_PERMITIDAS, {
  error: () => 'La moneda tiene que ser ARS o USD.',
})

/** compra/detalle-moneda-ars: la compra se carga en pesos (A-515). */
export const MonedaDeCompraSchema = z
  .string()
  .refine((m): boolean => m === 'ARS', 'La compra se carga en pesos (ARS).')

export const conEscalaDeDinero = (esquema: z.ZodNumber, campo = 'El monto') =>
  esquema.superRefine((valor, ctx) => {
    const mensaje = mensajeDeEscala(valor, campo)
    if (mensaje) ctx.addIssue({ code: z.ZodIssueCode.custom, message: mensaje })
  })

const exigirMoneda = (valor: unknown, ctx: z.RefinementCtx) => {
  const moneda = MonedaPermitidaSchema.safeParse(valor)
  if (!moneda.success)
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['moneda'],
      message: moneda.error.issues[0].message,
    })
}

const escalaDe = (campo: string, valor: unknown, ctx: z.RefinementCtx, nombre: string) => {
  const mensaje = typeof valor === 'number' ? mensajeDeEscala(valor, nombre) : null
  if (mensaje) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [campo], message: mensaje })
}

/** caja/abrir-moneda-ars-usd */
export const AbrirCajaConReglasSchema = AbrirCajaCommandSchema.superRefine((v, ctx) => {
  exigirMoneda(v.moneda, ctx)
  escalaDe('saldoInicialDeclarado', v.saldoInicialDeclarado, ctx, 'El saldo inicial')
})

/** caja/cerrar-moneda-ars-usd */
export const CerrarCajaConReglasSchema = ArquearCajaQuerySchema.superRefine((v, ctx) => {
  exigirMoneda(v.moneda, ctx)
  escalaDe('saldoFinalDeclarado', v.saldoFinalDeclarado, ctx, 'El saldo final')
})

/** pago/monto-dos-decimales */
export const RegistrarPagoConReglasSchema = RegistrarPagoCommandSchema.superRefine((v, ctx) =>
  escalaDe('monto', v.monto, ctx, 'El monto'),
)

/** gasto/monto-dos-decimales */
export const RegistrarGastoConReglasSchema = RegistrarGastoCommandSchema.superRefine((v, ctx) =>
  escalaDe('monto', v.monto, ctx, 'El monto'),
)

/** movimiento-entre-cuentas/monto-dos-decimales */
export const RegistrarMovimientoEntreCuentasConReglasSchema =
  RegistrarMovimientoEntreCuentasCommandSchema.superRefine((v, ctx) =>
    escalaDe('monto', v.monto, ctx, 'El monto'),
  )

/** producto/stock-inicial-no-negativo: el contrato publica el mínimo 0 y el esquema generado ya lo dice. */
export const CreateProductoConReglasSchema = CreateProductoCommandSchema

/** compra/detalle-cantidad-entera-por-bulto, compra/detalle-costo-positivo y compra/detalle-moneda-ars */
export const CompraDetalleConReglasSchema = CompraDetalleDtoSchema.superRefine((v, ctx) => {
  const agregar = (campo: string, resultado: z.ZodSafeParseResult<unknown>) => {
    if (!resultado.success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [campo],
        message: resultado.error.issues[0].message,
      })
    }
  }
  if (typeof v.cantidad === 'number') {
    const positiva = CantidadDeCompraSchema.safeParse(v.cantidad)
    agregar('cantidad', positiva)
    if (positiva.success && !esCantidadEnteraSiEsBulto(v.unidadCompra, v.cantidad)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cantidad'],
        message: 'En bulto la cantidad tiene que ser un número entero',
      })
    }
  }
  if (typeof v.costoUnitario === 'number')
    agregar('costoUnitario', CostoUnitarioDeCompraSchema.safeParse(v.costoUnitario))
  agregar('monedaCosto', MonedaDeCompraSchema.safeParse(v.monedaCosto))
})

/** comprobante-compra/cuit-del-emisor-valido: lo mismo que `Cuit.EsValido` del backend. */
export const ComprobanteCompraInputConReglasSchema = ComprobanteCompraInputSchema.superRefine(
  (v, ctx) => {
    if (typeof v.cuitEmisor !== 'string' || !cuitEsValido(v.cuitEmisor)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cuitEmisor'],
        message: 'El CUIT del emisor no es válido',
      })
    }
  },
)

const MENSAJE_COMISION_CEDIDA =
  'El porcentaje de comisión cedido debe estar entre 0 y 100 sin incluir los extremos'

/** venta/comision-cedida-rango-condicional: el rango, para usar también en el campo del formulario. */
export const PorcentajeComisionCedidoSchema = z
  .number()
  .gt(0, MENSAJE_COMISION_CEDIDA)
  .lt(100, MENSAJE_COMISION_CEDIDA)

/** venta/comision-cedida-rango-condicional: solo cuando viene. */
export const CreateVentaConReglasSchema = CreateVentaCommandSchema.superRefine((v, ctx) => {
  const p = v.porcentajeComisionCedido
  if (typeof p === 'number' && !PorcentajeComisionCedidoSchema.safeParse(p).success) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['porcentajeComisionCedido'],
      message: MENSAJE_COMISION_CEDIDA,
    })
  }
})

/** socio/email-formato: formato de email válido o vacío. El servidor usa la misma expresión (EmailValidationExtensions). */
export const EmailDeSocioSchema = z.string().email('Email inválido').or(z.literal(''))

/** socio/email-formato */
export const CreateSocioConReglasSchema = CreateSocioCommandSchema.superRefine((v, ctx) => {
  if (typeof v.email === 'string' && !EmailDeSocioSchema.safeParse(v.email).success)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['email'], message: 'Email inválido' })
})

/** Esquema web de cada validador del backend que tiene un fixture de paridad. */
export const ESQUEMAS_POR_VALIDADOR: Record<string, z.ZodTypeAny> = {
  AbrirCajaCommandValidator: AbrirCajaConReglasSchema,
  AutorizarVentaCommandValidator: AutorizarVentaConReglasSchema,
  CerrarCajaCommandValidator: CerrarCajaConReglasSchema,
  CompraDetalleDtoValidator: CompraDetalleConReglasSchema,
  ComprobanteCompraInputValidator: ComprobanteCompraInputConReglasSchema,
  CreateProductoValidator: CreateProductoConReglasSchema,
  CreateSocioCommandValidator: CreateSocioConReglasSchema,
  CreateVentaCommandValidator: CreateVentaConReglasSchema,
  RegistrarGastoCommandValidator: RegistrarGastoConReglasSchema,
  RegistrarMovimientoEntreCuentasCommandValidator: RegistrarMovimientoEntreCuentasConReglasSchema,
  RegistrarPagoCommandValidator: RegistrarPagoConReglasSchema,
}
