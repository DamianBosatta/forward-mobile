/**
 * @forward/reglas: lógica de negocio PURA que comparten la web y mobile (C-022, D25).
 *
 * Sin React, sin fetch, sin zod y sin imports fuera de esta carpeta: mobile copia `src/` entera
 * con `sync:reglas` y verifica el hash con `check:reglas`. Lo que deriva del backend (tipos,
 * esquemas, códigos de error) NO vive acá: se genera en cada repo desde `openapi.json`.
 */
export { canonizarCuit, cuitDigitosFaltantes, cuitEsValido, formatearCuit } from './cuit'
export { formatearTelefono } from './telefono'
export { CLAVE_LARGO_MINIMO, evaluarClave, mensajesDeClave } from './clave'
export type { CodigoRequisitoClave, RequisitoClave } from './clave'
export {
  tieneComoMuchoDosDecimales,
  mensajeDeEscala,
  DIGITOS_ENTEROS_DE_DINERO,
  redondearDosDecimales,
  redondear2,
  formatearMonto,
  formatearCostoUnitario,
  aDecimal,
  aNumero,
  sumarDecimales,
  restarDecimales,
  multiplicarDecimales,
  dividirPorCien,
  redondearDecimal,
  multiplicarYRedondear,
  conDescuento,
  sumarMontos,
} from './dinero'
export type { Decimal } from './dinero'
export { pisoCesionComision } from './comisiones'
export { MONEDAS_PERMITIDAS } from './monedas'
export type { MonedaPermitida } from './monedas'
export { esCantidadEnteraSiEsBulto } from './compras'
export { CASOS } from './casos'
export { ejecutarCasos } from './casos/ejecutar'
export type { Caso, FallaDeCaso } from './casos/ejecutar'
export {
  ESTADO_VENTA,
  ESTADO_COMPRA,
  ESTADO_HOJA_RUTA,
  resolverEstadoVenta,
  resolverEstadoHojaRuta,
} from './estados'
export type {
  TonoEstado,
  EstadoInfo,
  EstadoVentaNombre,
  EstadoVentaInfo,
  EstadoCompraNombre,
  EstadoCompraInfo,
  EstadoHojaRutaNombre,
  EstadoHojaRutaInfo,
} from './estados'
export { DIA_ISO, diaAFecha, fechaADia, diaATexto, textoADia } from './fechas'
export {
  DIAS_DE_GRACIA_PROVISORIO,
  MENSAJE_FALTA_LOCALIDAD_CLIENTE,
  faltaLocalidadDelCliente,
  CAMPOS_OBLIGATORIOS_CLIENTE,
  OBLIGATORIOS_CLIENTE,
  validarCondicionesPagoCliente,
  validarPlazoCondicionPago,
} from './socios'
export type { CampoObligatorioCliente, ErrorCondicionPagoCliente } from './socios'
