// Generado, no editar: `pnpm generate:schemas` lo escribe desde Forward-Api/openapi.json.
// Reglas simples de los validadores del backend (L-23). Todo es opcional porque el contrato
// no publica `required`; las reglas entre campos (Must) viven en ../reglas.
import { z } from 'zod'

export const AbrirCajaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  depositoId: z.string().optional(),
  moneda: z.string().min(1).max(3).nullable().optional(),
  motivoDiferencia: z.string().max(100).nullable().optional(),
  saldoInicialDeclarado: z.number().min(0).optional(),
  usuarioId: z.string().optional(),
})

export const AcreditarChequeCommandSchema = z.object({
  chequeId: z.string().optional(),
  claveIdempotencia: z.string().nullable().optional(),
})

export const AcreditarTarjetaCommandSchema = z.object({
  acreditacionTarjetaId: z.string().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  cuentaDestinoId: z.string().optional(),
})

export const ActivarCuentaCorrienteCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  id: z.string().optional(),
})

export const ActualizarAvisosTalonarioCommandSchema = z.object({
  diasAvisoCai: z.number().int().min(1).max(365).optional(),
  porcentajeAvisoRangoCai: z.number().int().min(1).max(50).optional(),
})

export const AmbienteArcaSchema = z.enum(['Homologacion', 'Produccion'])

export const ActualizarConfiguracionArcaCommandSchema = z.object({
  ambiente: AmbienteArcaSchema.optional(),
  certificadoRuta: z.string().nullable().optional(),
  cuit: z.string().nullable().optional(),
  habilitada: z.boolean().optional(),
  puntoVentaId: z.string().nullable().optional(),
})

export const AmbienteCotSchema = z.enum(['Prueba', 'Produccion'])

export const ActualizarConfiguracionCotCommandSchema = z.object({
  ambiente: AmbienteCotSchema.optional(),
  habilitado: z.boolean().optional(),
})

export const ActualizarListaPrecioCommandSchema = z.object({
  activa: z.boolean().optional(),
  markupPorcentaje: z.number().min(0).optional(),
  nombre: z.string().min(1).max(100).nullable().optional(),
})

export const MinimoDeStockItemSchema = z.object({
  minimoEsperado: z.number().optional(),
  productoId: z.string().optional(),
  stockMinimo: z.number().optional(),
})

export const ActualizarMinimosDeStockCommandSchema = z.object({
  depositoId: z.string().optional(),
  items: z.array(MinimoDeStockItemSchema).min(1).optional(),
})

export const ActualizarMisPreferenciasCommandSchema = z.object({
  foto: z.string().nullable().optional(),
  temaPreferido: z.string().nullable().optional(),
})

export const TipoOfertaSchema = z.enum(['Porcentaje', 'PrecioFijo'])

export const ActualizarOfertaCommandSchema = z.object({
  desde: z.string().optional(),
  hasta: z.string().nullable().optional(),
  id: z.string().optional(),
  nota: z.string().max(280).nullable().optional(),
  tipo: TipoOfertaSchema.optional(),
  valor: z.number().optional(),
})

export const TipoNotificacionSchema = z.enum([
  'CajaSinCerrar',
  'PedidoEditadoPorDeposito',
  'SocioProvisorioPorVencer',
  'SocioDesactivadoAutomaticamente',
  'SolicitudCambioSocio',
  'SolicitudCambioResuelta',
  'ImportacionCompletada',
  'VentaNoEntregada',
  'PresupuestoPorVencer',
  'ChequePorVencer',
  'VentaRechazadaAutorizacion',
  'VentaPendienteAutorizacion',
  'VentaAutorizada',
  'PagoProveedorPorVencer',
  'PagoProveedorVencido',
  'VentaRegularizadaPorCobro',
  'VencimientoCalendario',
  'RecordatorioPersonal',
  'ResumenSemanal',
  'ResumenMensual',
  'EntregasPasadasAlProximoDia',
  'FiscalSuperaStockReal',
  'TalonarioRemitoPorVencer',
  'TalonarioRemitoPorAgotarse',
  'RemitosSinFacturaAntesDelCierre',
  'RemitosEntregadosSinFactura',
  'RemitosSinFacturaAlCierre',
  'TransferenciaDelChofer',
  'ChequeFechaDeCobro',
  'ChequeSeVence',
  'ViajeSinUbicacion',
])

export const PreferenciaToastDtoSchema = z.object({
  tipo: TipoNotificacionSchema.optional(),
  toast: z.boolean().optional(),
})

export const ActualizarPreferenciasNotificacionCommandSchema = z.object({
  preferencias: z.array(PreferenciaToastDtoSchema).nullable().optional(),
})

export const ActualizarProveedorDeProductoCommandSchema = z.object({
  activo: z.boolean().optional(),
  codigoProveedor: z.string().max(100).nullable().optional(),
  esHabitual: z.boolean().optional(),
})

export const TipoMovimientoStockSchema = z.enum([
  'Compra',
  'Venta',
  'Transferencia',
  'Ajuste',
  'Reserva',
  'LiberacionReserva',
  'ReversionVenta',
  'Rotura',
])

export const AdjustStockCommandSchema = z.object({
  cantidad: z.number().optional(),
  cantidadNueva: z.number().nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  depositoId: z.string().optional(),
  observacion: z.string().min(3).max(500).nullable().optional(),
  productoId: z.string().optional(),
  tipoMovimiento: TipoMovimientoStockSchema.optional(),
})

export const ChequeDetalleItemSchema = z.object({
  banco: z.string().min(1).nullable().optional(),
  fechaEmision: z.string().optional(),
  fechaPago: z.string().optional(),
  imagenUrl: z.string().nullable().optional(),
  monto: z.number().gt(0).optional(),
  numero: z.string().min(1).nullable().optional(),
  titular: z.string().min(1).nullable().optional(),
})

export const LineaCobroEntregaInputSchema = z.object({
  cheques: z.array(ChequeDetalleItemSchema).nullable().optional(),
  fotoUrl: z.string().nullable().optional(),
  medioPagoId: z.string().optional(),
  monto: z.number().gt(0).optional(),
})

export const AgregarCobroTardioCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  clienteId: z.string().optional(),
  lineas: z.array(LineaCobroEntregaInputSchema).nullable().optional(),
  paradaId: z.string().nullable().optional(),
})

export const AgregarEntregaTardiaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  evidenciaUrl: z.string().nullable().optional(),
  nombreReceptor: z.string().max(160).nullable().optional(),
  observaciones: z.string().max(500).nullable().optional(),
  ventaId: z.string().optional(),
})

export const AgregarParadaRequestSchema = z.object({ ventaId: z.string().optional() })

export const AgregarProveedorAProductoCommandSchema = z.object({
  codigoProveedor: z.string().max(100).nullable().optional(),
  esHabitual: z.boolean().optional(),
  socioId: z.string().optional(),
})

export const AgregarVisitaTardiaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  clienteId: z.string().optional(),
  observaciones: z.string().max(500).nullable().optional(),
})

export const SentidoAjusteCuentaSchema = z.enum(['AFavor', 'EnContra'])

export const TipoCuentaSocioSchema = z.enum(['Tst', 'Normal'])

export const AjustarCuentaSocioCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  monto: z.number().gt(0).optional(),
  motivo: z.string().max(400).nullable().optional(),
  sentido: SentidoAjusteCuentaSchema.optional(),
  socioId: z.string().optional(),
  tipoCuenta: TipoCuentaSocioSchema.optional(),
})

export const CambioCantidadDtoSchema = z.object({
  detalleId: z.string().optional(),
  nuevaCantidad: z.number().optional(),
})

export const AjustarPedidoEnViajeCommandSchema = z.object({
  cambios: z.array(CambioCantidadDtoSchema).min(1).nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
  version: z.number().int().optional(),
})

export const AjustarStockFiscalCommandSchema = z.object({
  cantidad: z.number().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  costoUnitario: z.number().nullable().optional(),
  motivo: z.string().max(500).nullable().optional(),
})

export const AnalizarImportacionCommandSchema = z.object({
  importacionJobId: z.string().optional(),
  mapeo: z.record(z.string(), z.string()).nullable().optional(),
})

export const AnularAjusteCuentaSocioCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().max(400).nullable().optional(),
  movimientoId: z.string().optional(),
  socioId: z.string().optional(),
})

export const AnularDevolucionProveedorCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  compraId: z.string().optional(),
  devolucionId: z.string().optional(),
  motivo: z.string().min(1).max(280).nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const AnularFacturaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  id: z.string().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
})

export const AnularGastoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  gastoId: z.string().optional(),
  motivo: z.string().nullable().optional(),
})

export const AnularMovimientoInternoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
  movimientoInternoId: z.string().optional(),
})

export const AnularPagoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivoAnulacion: z.string().min(1).max(500).nullable().optional(),
  pagoId: z.string().optional(),
  usuarioId: z.string().optional(),
})

export const AnularRecepcionCompraCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  compraId: z.string().optional(),
  motivo: z.string().min(1).max(280).nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const AnularRemitoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  id: z.string().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
})

export const AnularTransaccionCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
  transaccionId: z.string().optional(),
  usuarioId: z.string().optional(),
})

export const AnularVentaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivoAnulacion: z.string().min(1).max(500).nullable().optional(),
  usuarioModificadorId: z.string().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const AccionMasivaProductoSchema = z.enum([
  'Activar',
  'Desactivar',
  'AjustarMarkup',
  'AumentarCosto',
])

export const AplicarAccionMasivaProductosCommandSchema = z.object({
  accion: AccionMasivaProductoSchema.optional(),
  aumentoCostoPorcentaje: z.number().nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  markupPorcentaje: z.number().nullable().optional(),
  productoIds: z.array(z.string()).optional(),
})

export const AprobarRendicionChoferRequestSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
})

export const ArquearCajaQuerySchema = z.object({
  moneda: z.string().min(1).max(3).nullable().optional(),
  saldoFinalDeclarado: z.number().min(0).optional(),
})

export const AsignarComprobantePagoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  comprobanteUrl: z.string().nullable().optional(),
  pagoId: z.string().optional(),
})

export const AsignarDepositosProductoCommandSchema = z.object({
  depositoIds: z.array(z.string()).min(1).nullable().optional(),
  productoId: z.string().optional(),
})

export const AsignarDepositosSocioCommandSchema = z.object({
  depositoIds: z.array(z.string()).min(1).nullable().optional(),
  socioId: z.string().optional(),
})

export const AsignarFotoFacturaProveedorCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  fotoUrl: z.string().nullable().optional(),
})

export const AsignarImagenChequeCommandSchema = z.object({
  chequeId: z.string().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  imagenUrl: z.string().nullable().optional(),
})

export const AsignarVendedorResponsableCommandSchema = z.object({
  socioId: z.string().optional(),
  vendedorResponsableId: z.string().optional(),
})

export const AsignarVendedorResponsableMasivoCommandSchema = z.object({
  socioIds: z.array(z.string()).min(1).nullable().optional(),
  vendedorResponsableId: z.string().optional(),
})

export const AssignRoleRequestDtoSchema = z.object({
  roleName: z.string().min(1).nullable().optional(),
})

export const AutorizarCotPesoIncompletoRequestSchema = z.object({
  motivo: z.string().nullable().optional(),
})

export const AutorizarCotPesoIncompletoTransferenciaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const RoturaDevolucionInputSchema = z.object({
  cantidad: z.number().optional(),
  notaCreditoItemId: z.string().optional(),
})

export const AutorizarDevolucionRequestSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  roturas: z.array(RoturaDevolucionInputSchema).nullable().optional(),
})

export const AutorizarPedidoTransferenciaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  pedidoId: z.string().optional(),
})

export const AjusteLineaAutorizacionDtoSchema = z.object({
  cantidadNueva: z.number().optional(),
  ventaDetalleId: z.string().optional(),
})

export const AutorizarVentaCommandSchema = z.object({
  ajustes: z.array(AjusteLineaAutorizacionDtoSchema).nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  descuentoAdicionalPorcentaje: z.number().nullable().optional(),
  isAdminUser: z.boolean().optional(),
  razon: z.string().max(500).nullable().optional(),
  usuarioId: z.string().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const FranjaHorariaDtoSchema = z.object({
  desde: z.string().min(1).optional(),
  dia: z.number().int().optional(),
  esValida: z.boolean().optional(),
  hasta: z.string().min(1).optional(),
})

export const ProvinciaSchema = z.enum([
  'CiudadAutonomaDeBuenosAires',
  'BuenosAires',
  'Catamarca',
  'Chaco',
  'Chubut',
  'Cordoba',
  'Corrientes',
  'EntreRios',
  'Formosa',
  'Jujuy',
  'LaPampa',
  'LaRioja',
  'Mendoza',
  'Misiones',
  'Neuquen',
  'RioNegro',
  'Salta',
  'SanJuan',
  'SanLuis',
  'SantaCruz',
  'SantaFe',
  'SantiagoDelEstero',
  'TierraDelFuego',
  'Tucuman',
])

export const DatosDireccionEntregaDtoSchema = z.object({
  calle: z.string().max(120).nullable().optional(),
  codigoPostal: z.string().nullable().optional(),
  direccion: z.string().min(1).max(250).nullable().optional(),
  horario: z.array(FranjaHorariaDtoSchema).nullable().optional(),
  latitud: z.number().nullable().optional(),
  localidad: z.string().max(100).nullable().optional(),
  longitud: z.number().nullable().optional(),
  nombre: z.string().min(1).max(120).nullable().optional(),
  numero: z.string().max(10).nullable().optional(),
  provincia: ProvinciaSchema.optional(),
  telefono: z.string().max(50).nullable().optional(),
})

export const CambiarDireccionEntregaDepositoCommandSchema = z.object({
  direccionEntregaId: z.string().nullable().optional(),
  motivo: z.string().max(500).nullable().optional(),
  nuevaDireccion: DatosDireccionEntregaDtoSchema.optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const CambiarEstadoOfertaCommandSchema = z.object({
  habilitada: z.boolean().optional(),
  id: z.string().optional(),
})

export const EstadoTareaSchema = z.enum(['Pendiente', 'EnCurso', 'Hecha', 'Cancelada'])

export const CambiarEstadoTareaCommandSchema = z.object({ estado: EstadoTareaSchema.optional() })

export const CambiarEstadoVarianteRequestSchema = z.object({ activo: z.boolean().optional() })

export const CambiarUbicacionDeJornadaCommandSchema = z.object({
  conUbicacion: z.boolean().optional(),
})

export const CancelCompraCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  compraId: z.string().optional(),
  motivoAnulacion: z.string().min(1).max(500).nullable().optional(),
})

export const CancelarFacturaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  id: z.string().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
})

export const CancelarPedidoTransferenciaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  pedidoId: z.string().optional(),
})

export const CancelarTransferenciaEfectivoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  transferenciaId: z.string().optional(),
})

export const CancelarTransferenciaStockCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().max(280).nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const CargarCodigoCotRequestSchema = z.object({
  codigo: z.string().max(30).nullable().optional(),
})

export const CargarCodigoCotTransferenciaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  codigo: z.string().nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const AlicuotaIvaSchema = z.enum([
  'Cero',
  'DiezComaCinco',
  'Veintiuno',
  'Veintisiete',
  'Cinco',
  'DosComaCinco',
])

export const AlicuotaComprobanteInputSchema = z.object({
  alicuota: AlicuotaIvaSchema.optional(),
  iva: z.number().min(0).optional(),
  netoGravado: z.number().min(0).optional(),
})

export const LetraComprobanteSchema = z.enum(['A', 'B', 'C'])

export const TipoComprobanteRecibidoSchema = z.enum([
  'Factura',
  'NotaCredito',
  'NotaDebito',
  'Recibo',
  'Ticket',
  'Otro',
])

export const TipoTributoRecibidoSchema = z.enum([
  'PercepcionIva',
  'PercepcionIibb',
  'PercepcionNacional',
  'PercepcionMunicipal',
  'ImpuestoInterno',
  'Otro',
])

export const TributoComprobanteInputSchema = z.object({
  importe: z.number().min(0).optional(),
  jurisdiccion: z.string().max(10).nullable().optional(),
  tipo: TipoTributoRecibidoSchema.optional(),
})

export const ComprobanteCompraInputSchema = z.object({
  alicuotas: z.array(AlicuotaComprobanteInputSchema).nullable().optional(),
  cuitEmisor: z.string().nullable().optional(),
  exento: z.number().min(0).optional(),
  fecha: z.string().optional(),
  letra: LetraComprobanteSchema.optional(),
  noGravado: z.number().min(0).optional(),
  numero: z.number().int().min(1).max(99999999).optional(),
  puntoVenta: z.number().int().min(1).max(99999).optional(),
  razonSocialEmisor: z.string().min(1).max(200).nullable().optional(),
  tipo: TipoComprobanteRecibidoSchema.optional(),
  total: z.number().min(0).optional(),
  tributos: z.array(TributoComprobanteInputSchema).nullable().optional(),
})

export const CargarNotaCreditoDevolucionCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  compraId: z.string().optional(),
  devolucionId: z.string().optional(),
  notaCredito: ComprobanteCompraInputSchema.optional(),
  version: z.number().int().nullable().optional(),
})

export const CargarPendientesCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  movimientoIds: z.array(z.string()).nullable().optional(),
})

export const CargarSaldoInicialCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  id: z.string().optional(),
  monto: z.number().min(0).optional(),
  motivo: z.string().min(1).max(400).nullable().optional(),
})

export const CatalogoExcelRequestSchema = z.object({
  categoriaId: z.string().nullable().optional(),
  columnas: z.array(z.string()).nullable().optional(),
  marca: z.string().nullable().optional(),
  productoIds: z.array(z.string()).nullable().optional(),
  searchTerm: z.string().max(100).nullable().optional(),
  stockIds: z.array(z.string()).nullable().optional(),
})

export const CerrarCajaConArqueoRequestSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  diferenciaVista: z.number().optional(),
  moneda: z.string().min(1).max(3).nullable().optional(),
  motivoDiferencia: z.string().max(500).nullable().optional(),
  pendientesVistos: z.number().int().min(0).optional(),
  saldoFinalDeclarado: z.number().min(0).optional(),
})

export const CerrarJornadaCommandSchema = z.object({ cerradaEn: z.string().optional() })

export const CerrarSesionRequestSchema = z.object({
  refreshToken: z.string().nullable().optional(),
})

export const CerrarVigenciaReglaComisionCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  hasta: z.string().optional(),
  id: z.string().optional(),
})

export const ChangePasswordCommandSchema = z.object({
  confirmNewPassword: z.string().nullable().optional(),
  currentPassword: z.string().min(1).nullable().optional(),
  email: z.string().min(1).nullable().optional(),
  newPassword: z.string().nullable().optional(),
})

export const CobrarParadaCobroCommandSchema = z.object({
  claveIdempotencia: z.string().max(200).nullable().optional(),
  lineas: z.array(LineaCobroEntregaInputSchema).nullable().optional(),
  resueltaEn: z.string().nullable().optional(),
})

export const CompletarPendienteRendicionRequestSchema = z.object({
  cheques: z.array(ChequeDetalleItemSchema).nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  cuentaPropiaId: z.string().nullable().optional(),
  proveedorDestinoId: z.string().nullable().optional(),
})

export const ConciliacionDtoSchema = z.object({
  montoAplicar: z.number().optional(),
  movimientoCuentaId: z.string().optional(),
})

export const ConciliarPagoCommandSchema = z.object({
  aplicaciones: z.array(ConciliacionDtoSchema).min(1).nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  pagoId: z.string().optional(),
  usuarioGeneradorId: z.string().optional(),
})

export const AccionPrecioVentaSchema = z.enum(['Actualizar', 'Mantener'])

export const EleccionDePrecioSchema = z.object({
  accion: AccionPrecioVentaSchema.optional(),
  precioVentaActual: z.number().optional(),
  precioVentaActualizado: z.number().optional(),
  productoId: z.string().optional(),
})

export const ConfirmarCompraCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  compraId: z.string().optional(),
  costosRevisados: z.boolean().optional(),
  eleccionesDePrecio: z.array(EleccionDePrecioSchema).nullable().optional(),
  usuarioId: z.string().optional(),
})

export const PoliticaDuplicadosSchema = z.enum(['Omitir', 'Actualizar', 'CrearIgual'])

export const ConfirmarImportacionCommandSchema = z.object({
  importacionJobId: z.string().optional(),
  politicaDuplicados: PoliticaDuplicadosSchema.optional(),
})

export const ConfirmarRetiroCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  dni: z.string().max(20).nullable().optional(),
  fotoUrl: z.string().max(500).nullable().optional(),
  nombreRetira: z.string().min(1).max(160).nullable().optional(),
  observacion: z.string().max(500).nullable().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const ConfirmarTransferenciaStockCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const ConfirmarYRecibirCompraCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  comprobante: ComprobanteCompraInputSchema.optional(),
  costosRevisados: z.boolean().optional(),
  eleccionesDePrecio: z.array(EleccionDePrecioSchema).nullable().optional(),
  fechaFacturaProveedor: z.string().nullable().optional(),
  gastosOperativos: z.number().nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const ConvertirPresupuestoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivoVentaSinStock: z.string().max(500).nullable().optional(),
  usuarioGeneradorId: z.string().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const CorregirCesionComisionCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  nuevoPorcentaje: z.number().gt(0).lt(100).nullable().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const CorregirParadaAEntregadaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
})

export const CantidadRealTrasladadaInputSchema = z.object({
  cantidadReal: z.number().optional(),
  productoId: z.string().optional(),
})

export const CorregirTransferenciaStockCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  items: z.array(CantidadRealTrasladadaInputSchema).min(1).nullable().optional(),
  motivo: z.string().min(1).max(280).nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const FrecuenciaRecurrenciaSchema = z.enum([
  'Mensual',
  'Anual',
  'CadaNDias',
  'CadaNMeses',
  'Semanal',
])

export const RecurrenciaDtoSchema = z.object({
  diaDelMes: z.number().int().nullable().optional(),
  diasSemana: z.array(z.number().int()).nullable().optional(),
  fechaFin: z.string().nullable().optional(),
  frecuencia: FrecuenciaRecurrenciaSchema.optional(),
  intervalo: z.number().int().optional(),
})

export const TipoEventoCalendarioSchema = z.enum([
  'VencimientoCompra',
  'ChequeEmitido',
  'ChequeRecibido',
  'ServicioRecurrente',
  'ObligacionPeriodica',
  'Manual',
])

export const TipoTareaSchema = z.enum(['General', 'EntregaPendiente', 'CobroPendiente'])

export const VisibilidadEventoSchema = z.enum(['Personal', 'Administracion'])

export const CrearEventoCommandSchema = z.object({
  asignadosIds: z.array(z.string()).nullable().optional(),
  avisarDiasAntes: z.number().int().min(0).max(30).optional(),
  claveIdempotencia: z.string().nullable().optional(),
  depositoId: z.string().nullable().optional(),
  descripcion: z.string().max(500).nullable().optional(),
  fechaInicio: z.string().optional(),
  hora: z.string().nullable().optional(),
  montoEstimado: z.number().nullable().optional(),
  recurrencia: RecurrenciaDtoSchema.optional(),
  socioComercialId: z.string().nullable().optional(),
  subtipo: z.string().max(60).nullable().optional(),
  tipo: TipoEventoCalendarioSchema.optional(),
  tipoTarea: TipoTareaSchema.optional(),
  titulo: z.string().min(1).max(150).optional(),
  ventaId: z.string().nullable().optional(),
  visibilidad: VisibilidadEventoSchema.optional(),
})

export const LineaConceptoDtoSchema = z.object({
  alicuota: AlicuotaIvaSchema.optional(),
  cantidad: z.number().optional(),
  descripcion: z.string().nullable().optional(),
  precioUnitario: z.number().optional(),
})

export const CrearFacturaPorConceptoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  clienteId: z.string().optional(),
  lineas: z.array(LineaConceptoDtoSchema).min(1).nullable().optional(),
  puntoVentaId: z.string().optional(),
})

export const CrearFeriadoCommandSchema = z.object({
  descripcion: z.string().nullable().optional(),
  fecha: z.string().optional(),
})

export const ParadaRequestSchema = z.object({
  direccionDestino: z.string().nullable().optional(),
  latitud: z.number().optional(),
  longitud: z.number().optional(),
  ventaId: z.string().optional(),
})

export const CrearHojaRutaCommandSchema = z.object({
  choferId: z.string().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  depositoId: z.string().nullable().optional(),
  fechaSalida: z.string().optional(),
  paradas: z.array(ParadaRequestSchema).nullable().optional(),
  vehiculoId: z.string().optional(),
})

export const CrearListaPrecioCommandSchema = z.object({
  markupPorcentaje: z.number().min(0).optional(),
  nombre: z.string().min(1).max(100).nullable().optional(),
})

export const CrearNotaCreditoDescuentoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  facturaId: z.string().optional(),
  importe: z.number().gt(0).optional(),
  motivo: z.string().min(1).max(186).nullable().optional(),
})

export const CrearOfertaCommandSchema = z.object({
  desde: z.string().optional(),
  hasta: z.string().nullable().optional(),
  nota: z.string().max(280).nullable().optional(),
  productoId: z.string().optional(),
  tipo: TipoOfertaSchema.optional(),
  valor: z.number().optional(),
})

export const LineaTransferenciaInputSchema = z.object({
  cantidad: z.number().optional(),
  productoId: z.string().optional(),
})

export const CrearPedidoTransferenciaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  depositoOrigenId: z.string().optional(),
  items: z.array(LineaTransferenciaInputSchema).min(1).nullable().optional(),
  observacion: z.string().max(280).nullable().optional(),
})

export const UsoPuntoVentaSchema = z.enum([
  'RemitosCai',
  'FacturasManuales',
  'FacturasElectronicas',
  'FacturasAPedido',
])

export const CrearPuntoVentaCommandSchema = z.object({
  nombre: z.string().nullable().optional(),
  numero: z.number().int().optional(),
  uso: UsoPuntoVentaSchema.optional(),
})

export const AlcanceReglaComisionSchema = z.enum([
  'Articulo',
  'Subcategoria',
  'Categoria',
  'Familia',
  'Linea',
])

export const CrearReglaComisionCommandSchema = z.object({
  alcance: AlcanceReglaComisionSchema.optional(),
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().max(200).nullable().optional(),
  porcentaje: z.number().optional(),
  targetId: z.string().optional(),
  vendedorId: z.string().nullable().optional(),
  vigenciaDesde: z.string().optional(),
  vigenciaHasta: z.string().nullable().optional(),
})

export const DatosImprentaRequestSchema = z.object({
  cuit: z.string().nullable().optional(),
  fecha: z.string().optional(),
  habilitacion: z.string().nullable().optional(),
  razonSocial: z.string().nullable().optional(),
})

export const OrigenTalonarioRemitoSchema = z.enum(['Autoimpresor', 'Imprenta'])

export const CrearTalonarioRemitoCommandSchema = z.object({
  cai: z.string().nullable().optional(),
  esContingencia: z.boolean().optional(),
  fechaVencimientoCai: z.string().optional(),
  imprenta: DatosImprentaRequestSchema.optional(),
  numeroDesde: z.number().int().optional(),
  numeroHasta: z.number().int().optional(),
  origen: OrigenTalonarioRemitoSchema.optional(),
  puntoVentaId: z.string().optional(),
})

export const CrearTransferenciaStockCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  depositoDestinoId: z.string().optional(),
  depositoOrigenId: z.string().optional(),
  items: z.array(LineaTransferenciaInputSchema).min(1).nullable().optional(),
  observacion: z.string().max(280).nullable().optional(),
})

export const CrearUmbralCotCommandSchema = z.object({
  importeNeto: z.number().optional(),
  pesoKg: z.number().optional(),
  vigenteDesde: z.string().nullable().optional(),
})

export const CreateCategoriaCommandSchema = z.object({
  categoriaPadreId: z.string().nullable().optional(),
  codigo: z.string().nullable().optional(),
  nivel: z.number().int().min(1).max(4).optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
})

export const CreateCompraBorradorCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  depositoId: z.string().optional(),
  proveedorId: z.string().optional(),
})

export const UnidadCompraSchema = z.enum(['Unidad', 'Bulto', 'BultoMadre', 'Pack'])

export const CompraDetalleDtoSchema = z.object({
  cantidad: z.number().min(0).optional(),
  costoUnitario: z.number().min(0).optional(),
  monedaCosto: z.string().nullable().optional(),
  productoId: z.string().optional(),
  unidadCompra: UnidadCompraSchema.optional(),
})

export const CreateCompraCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  depositoId: z.string().optional(),
  descuentoPorcentaje: z.number().min(0).max(100).optional(),
  detalles: z.array(CompraDetalleDtoSchema).min(1).nullable().optional(),
  gastosOperativos: z.number().min(0).optional(),
  proveedorId: z.string().optional(),
  usuarioGeneradorId: z.string().optional(),
})

export const CreateCuentaBancariaSocioCommandSchema = z.object({
  alias: z.string().min(1).max(120).nullable().optional(),
  banco: z.string().max(120).nullable().optional(),
  cbu: z.string().max(30).nullable().optional(),
  socioComercialId: z.string().optional(),
  titular: z.string().max(150).nullable().optional(),
})

export const CreateCuentaCorrienteCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  esPrincipal: z.boolean().optional(),
  nombre: z.string().nullable().optional(),
  socioComercialId: z.string().nullable().optional(),
  vendedorId: z.string().nullable().optional(),
})

export const FormaVentaDepositoSchema = z.enum(['Mayorista', 'Minorista'])

export const CreateDepositoCommandSchema = z.object({
  calle: z.string().max(120).nullable().optional(),
  codigoPostal: z.string().nullable().optional(),
  direccion: z.string().max(250).nullable().optional(),
  formaVenta: FormaVentaDepositoSchema.optional(),
  latitude: z.number().nullable().optional(),
  listaPrecioId: z.string().nullable().optional(),
  localidad: z.string().max(100).nullable().optional(),
  longitude: z.number().nullable().optional(),
  nombre: z.string().min(1).max(100).nullable().optional(),
  numero: z.string().max(10).nullable().optional(),
  provincia: ProvinciaSchema.optional(),
})

export const CreateFraganciaCommandSchema = z.object({
  nombre: z.string().min(1).max(150).nullable().optional(),
  productoPadreId: z.string().nullable().optional(),
})

export const CreateMedioPagoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  comisionPorcentaje: z.number().min(0).max(100).optional(),
  diasAcreditacion: z.number().int().min(0).optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
  requiereCaja: z.boolean().optional(),
})

export const CreateProductoCommandSchema = z.object({
  activo: z.boolean().optional(),
  alicuotaIva: z.number().int().nullable().optional(),
  bultoContenido: z.number().optional(),
  bultoMadreContenido: z.number().nullable().optional(),
  categoriaId: z.string().nullable().optional(),
  codigoArba: z.string().max(6).nullable().optional(),
  codigoBarra: z.string().max(64).nullable().optional(),
  codigoPropio: z.string().nullable().optional(),
  codigoProveedor: z.string().max(100).nullable().optional(),
  cotUmbralPropioKg: z.number().nullable().optional(),
  descripcion: z.string().nullable().optional(),
  esCargaMasiva: z.boolean().optional(),
  fraccionMinimaVenta: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  marca: z.string().max(100).nullable().optional(),
  markupPorcentaje: z.number().min(0).max(100000).nullable().optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
  pesoKg: z.number().nullable().optional(),
  precioCompraBase: z.number().min(0).optional(),
  stockInicial: z.number().min(0).optional(),
  stockMinimo: z.number().min(0).max(2147483647).optional(),
  ubicacionDeposito: z.string().nullable().optional(),
  unidadArba: z.string().max(3).nullable().optional(),
  unidadMedida: z.string().nullable().optional(),
  ventaMinimaUnidades: z.number().optional(),
})

export const TipoCondicionPagoSchema = z.enum([
  'Contado',
  'DiasDesdeEntrega',
  'DiasDesdeFactura',
  'DiaFijoDelMes',
])

export const CondicionPagoClienteDtoSchema = z.object({
  descripcion: z.string().nullable().optional(),
  diaDelMes: z.number().int().nullable().optional(),
  dias: z.number().int().nullable().optional(),
  predeterminada: z.boolean().optional(),
  tipo: TipoCondicionPagoSchema.optional(),
})

export const CondicionPagoDtoSchema = z.object({
  descripcion: z.string().nullable().optional(),
  diaDelMes: z.number().int().nullable().optional(),
  dias: z.number().int().nullable().optional(),
  tipo: TipoCondicionPagoSchema.optional(),
})

export const TopeCreditoDtoSchema = z.object({ monto: z.number().nullable().optional() })

export const CreateSocioCommandSchema = z.object({
  altaProvisoria: z.boolean().optional(),
  calle: z.string().max(120).nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  codigoPostal: z.string().nullable().optional(),
  condicionIva: z.string().nullable().optional(),
  condicionIvaId: z.number().int().nullable().optional(),
  condicionPago: CondicionPagoDtoSchema.optional(),
  condicionesPagoCliente: z.array(CondicionPagoClienteDtoSchema).nullable().optional(),
  cuit: z.string().nullable().optional(),
  direccion: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  franjaEntrega: z.array(FranjaHorariaDtoSchema).nullable().optional(),
  horario: z.array(FranjaHorariaDtoSchema).nullable().optional(),
  latitud: z.number().nullable().optional(),
  localidad: z.string().max(100).nullable().optional(),
  longitud: z.number().nullable().optional(),
  nombreContacto: z.string().max(160).nullable().optional(),
  nombreFantasia: z.string().max(160).nullable().optional(),
  numero: z.string().max(10).nullable().optional(),
  provincia: ProvinciaSchema.optional(),
  razonSocial: z.string().min(1).nullable().optional(),
  saldoInicial: z.number().min(0).optional(),
  saldoInicialSentido: SentidoAjusteCuentaSchema.optional(),
  saldoInicialTipoCuenta: TipoCuentaSocioSchema.optional(),
  telefono: z.string().nullable().optional(),
  telefonoDireccionEntrega: z.string().max(50).nullable().optional(),
  tipoRaw: z.number().int().optional(),
  topeCredito: TopeCreditoDtoSchema.optional(),
  usuarioId: z.string().optional(),
})

export const CreateTipoGastoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
})

export const CreateTipoMovimientoInternoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
})

export const CreateUserPermissionRequestSchema = z.object({
  canCreate: z.boolean().optional(),
  canDelete: z.boolean().optional(),
  canRead: z.boolean().optional(),
  canUpdate: z.boolean().optional(),
  module: z.string().nullable().optional(),
})

export const CreateUserCommandSchema = z.object({
  apellido: z.string().min(1).max(50).nullable().optional(),
  email: z.string().min(1).nullable().optional(),
  nombre: z.string().min(1).max(50).nullable().optional(),
  password: z.string().nullable().optional(),
  permissions: z.array(CreateUserPermissionRequestSchema).nullable().optional(),
  puestoId: z.string().nullable().optional(),
  role: z.string().nullable().optional(),
})

export const CreateVehiculoCommandSchema = z.object({
  capacidadCargaKg: z.number().gt(0).optional(),
  claveIdempotencia: z.string().nullable().optional(),
  modelo: z.string().min(1).max(100).nullable().optional(),
  patente: z.string().min(1).max(20).nullable().optional(),
  transportistaCuit: z.string().nullable().optional(),
  transportistaRazonSocial: z.string().nullable().optional(),
})

export const TipoOperacionVentaSchema = z.enum(['Presupuesto', 'Pedido'])

export const CreateVentaBorradorCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  clienteId: z.string().optional(),
  depositoId: z.string().optional(),
  direccionEntregaId: z.string().nullable().optional(),
  tipoOperacion: TipoOperacionVentaSchema.optional(),
})

export const CreateVentaCommandItemDtoSchema = z.object({
  cantidad: z.number().gt(0).optional(),
  descuentoPorcentaje: z.number().min(0).max(100).optional(),
  productoId: z.string().optional(),
})

export const MetodoEntregaSchema = z.enum(['LogisticaPropia', 'RetiroEnLocal', 'Expreso'])

export const CreateVentaCommandSchema = z.object({
  borradorId: z.string().nullable().optional(),
  cargoFlete: z.number().min(0).optional(),
  claveIdempotencia: z.string().max(200).nullable().optional(),
  clienteId: z.string().optional(),
  conFactura: z.boolean().nullable().optional(),
  condicionPago: CondicionPagoDtoSchema.optional(),
  depositoId: z.string().optional(),
  descuentoGeneral: z.number().min(0).max(100).optional(),
  direccionEntregaId: z.string().nullable().optional(),
  entregaInmediata: z.boolean().optional(),
  fechaEntrega: z.string().nullable().optional(),
  items: z.array(CreateVentaCommandItemDtoSchema).min(1).nullable().optional(),
  metodoEntrega: MetodoEntregaSchema.optional(),
  motivoVentaSinStock: z.string().max(500).nullable().optional(),
  observaciones: z.string().max(500).nullable().optional(),
  porcentajeComisionCedido: z.number().nullable().optional(),
  tipoOperacion: TipoOperacionVentaSchema.optional(),
  totalEsperado: z.number().min(0).nullable().optional(),
  usuarioGeneradorId: z.string().optional(),
  vendedorId: z.string().optional(),
})

export const DarDeBajaPendienteRendicionRequestSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().nullable().optional(),
})

export const DebitarChequeCommandSchema = z.object({
  chequeId: z.string().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  cuentaCorrienteId: z.string().optional(),
})

export const DepositarChequeCommandSchema = z.object({
  chequeId: z.string().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  cuentaDestinoId: z.string().optional(),
})

export const DepositarChequesCommandSchema = z.object({
  chequeIds: z.array(z.string()).min(1).nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  cuentaDestinoId: z.string().optional(),
})

export const DesactivarCuentaCorrienteCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  id: z.string().optional(),
})

export const DesactivarReglaComisionCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  id: z.string().optional(),
})

export const DescartarBorradorCompraCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  compraId: z.string().optional(),
})

export const DescartarBorradorVentaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  ventaId: z.string().optional(),
})

export const DescartarNotificacionesCommandSchema = z.object({
  ids: z.array(z.string()).nullable().optional(),
})

export const DeshacerDebitoChequeCommandSchema = z.object({
  chequeId: z.string().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().max(500).nullable().optional(),
})

export const DeshacerLlegadasCommandSchema = z.object({
  paradaIds: z.array(z.string()).min(1).nullable().optional(),
})

export const DespacharExpresoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  numeroGuia: z.string().min(1).max(80).nullable().optional(),
  observacion: z.string().max(500).nullable().optional(),
  transportista: z.string().min(1).max(160).nullable().optional(),
  transportistaCuit: z.string().nullable().optional(),
  transportistaDomicilio: z.string().max(300).nullable().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const DespacharTransferenciaStockCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const DuplicarProductoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  productoId: z.string().optional(),
})

export const EditarEventoCommandSchema = z.object({
  asignadosIds: z.array(z.string()).nullable().optional(),
  avisarDiasAntes: z.number().int().min(0).max(30).optional(),
  depositoId: z.string().nullable().optional(),
  descripcion: z.string().max(500).nullable().optional(),
  fechaInicio: z.string().optional(),
  hora: z.string().nullable().optional(),
  montoEstimado: z.number().nullable().optional(),
  recurrencia: RecurrenciaDtoSchema.optional(),
  socioComercialId: z.string().nullable().optional(),
  subtipo: z.string().max(60).nullable().optional(),
  tipo: TipoEventoCalendarioSchema.optional(),
  tipoTarea: TipoTareaSchema.optional(),
  titulo: z.string().min(1).max(150).optional(),
})

export const EditarTransferenciaStockCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  depositoDestinoId: z.string().optional(),
  depositoOrigenId: z.string().optional(),
  items: z.array(LineaTransferenciaInputSchema).min(1).nullable().optional(),
  observacion: z.string().max(280).nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const EditarVentaDepositoCommandSchema = z.object({
  cambios: z.array(CambioCantidadDtoSchema).min(1).nullable().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const EditarVentaEntregadaItemDtoSchema = z.object({
  cantidad: z.number().optional(),
  descuentoPorcentaje: z.number().optional(),
  productoId: z.string().optional(),
})

export const EditarVentaEntregadaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  descuentoGeneral: z.number().min(0).max(100).optional(),
  id: z.string().optional(),
  items: z.array(EditarVentaEntregadaItemDtoSchema).min(1).nullable().optional(),
  motivo: z.string().nullable().optional(),
  version: z.number().int().optional(),
})

export const EliminarCompraCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  compraId: z.string().optional(),
  motivo: z.string().min(1).max(280).nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const EliminarDispositivoPushCommandSchema = z.object({
  token: z.string().nullable().optional(),
})

export const EmitirComprobanteFiscalNotaCreditoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  notaCreditoId: z.string().optional(),
})

export const EmitirFacturaArcaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
})

export const DestinoNotaCreditoSchema = z.enum(['SaldoAFavor', 'DevolucionDinero'])

export const NotaCreditoItemInputSchema = z.object({
  cantidad: z.number().optional(),
  ventaDetalleId: z.string().optional(),
})

export const EmitirNotaCreditoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  cuentaPropiaId: z.string().nullable().optional(),
  destino: DestinoNotaCreditoSchema.optional(),
  items: z.array(NotaCreditoItemInputSchema).min(1).nullable().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
  ventaId: z.string().optional(),
})

export const EmitirPermisoDeDispositivoRequestSchema = z.object({
  dispositivo: z.string().min(0).max(100).optional(),
  password: z.string().min(1).optional(),
})

export const EmpacarVentaCommandSchema = z.object({
  cantidadBultos: z.number().int().gt(0).max(500).optional(),
  claveIdempotencia: z.string().nullable().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const ImputacionCobroChoferSchema = z.enum(['PedidoActual', 'DeudaAnterior'])

export const CobroEnEntregaInputSchema = z.object({
  imputacion: ImputacionCobroChoferSchema.optional(),
  lineas: z.array(LineaCobroEntregaInputSchema).nullable().optional(),
})

export const DevolucionPorCantidadInputSchema = z.object({
  cantidad: z.number().optional(),
  productoPadreId: z.string().optional(),
})

export const DevolucionEnEntregaInputSchema = z.object({
  items: z.array(NotaCreditoItemInputSchema).nullable().optional(),
  motivo: z.string().nullable().optional(),
  porRepartir: z.array(DevolucionPorCantidadInputSchema).nullable().optional(),
})

export const FirmaEnEntregaInputSchema = z.object({ fotoUrl: z.string().nullable().optional() })

export const EntregarParadaCommandSchema = z.object({
  claveIdempotencia: z.string().max(200).nullable().optional(),
  cobro: CobroEnEntregaInputSchema.optional(),
  devolucion: DevolucionEnEntregaInputSchema.optional(),
  evidenciaUrl: z.string().nullable().optional(),
  firma: FirmaEnEntregaInputSchema.optional(),
  nombreReceptor: z.string().max(160).nullable().optional(),
  observaciones: z.string().max(1000).nullable().optional(),
  resueltaEn: z.string().nullable().optional(),
})

export const EntregarVentaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  usuarioModificadorId: z.string().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const EnviarTransferenciaEfectivoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  cuenta: TipoCuentaSocioSchema.optional(),
  depositoDestinoId: z.string().optional(),
  moneda: z.string().min(1).max(3).nullable().optional(),
  monto: z.number().gt(0).optional(),
  nota: z.string().max(500).nullable().optional(),
})

export const EnviarTrasladoEfectivoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  movimientoId: z.string().optional(),
})

export const FacturarAPedidoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  confirmarFueraDeTermino: z.boolean().optional(),
  motivo: z.string().max(500).nullable().optional(),
})

export const GenerarPedidoDeTareaCommandSchema = z.object({
  conFactura: z.boolean().nullable().optional(),
  depositoId: z.string().nullable().optional(),
  fechaEntrega: z.string().nullable().optional(),
  items: z.array(CreateVentaCommandItemDtoSchema).min(1).optional(),
  observaciones: z.string().nullable().optional(),
})

export const GenerarVariantesProductoCommandSchema = z.object({
  fraganciaIds: z.array(z.string()).nullable().optional(),
  productoPadreId: z.string().optional(),
  stockInicialPorFragancia: z.record(z.string(), z.number()).nullable().optional(),
})

export const DisponibilidadItemRequestSchema = z.object({
  cantidad: z.number().optional(),
  productoId: z.string().optional(),
})

export const GetDisponibilidadVentaQuerySchema = z.object({
  depositoId: z.string().optional(),
  items: z.array(DisponibilidadItemRequestSchema).min(1).nullable().optional(),
})

export const GetVistaPreviaPrecioQuerySchema = z.object({
  markupPorcentaje: z.number().min(0).max(100000).optional(),
  precioCompraBase: z.number().min(0).optional(),
  precioVenta: z.number().nullable().optional(),
})

export const GetVistaPreviaRentabilidadCompraQuerySchema = z.object({
  descuentoPorcentaje: z.number().optional(),
  detalles: z.array(CompraDetalleDtoSchema).nullable().optional(),
  gastosOperativos: z.number().optional(),
})

export const GuardarComprobanteCompraRequestSchema = z.object({
  alicuotas: z.array(AlicuotaComprobanteInputSchema).nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  cuitEmisor: z.string().nullable().optional(),
  exento: z.number().optional(),
  fecha: z.string().optional(),
  letra: LetraComprobanteSchema.optional(),
  noGravado: z.number().optional(),
  numero: z.number().int().optional(),
  puntoVenta: z.number().int().optional(),
  razonSocialEmisor: z.string().nullable().optional(),
  tipo: TipoComprobanteRecibidoSchema.optional(),
  total: z.number().optional(),
  tributos: z.array(TributoComprobanteInputSchema).nullable().optional(),
})

export const GuardarNotaPedidoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  compraId: z.string().optional(),
  version: z.number().int().optional(),
})

export const GuardarPresupuestoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const IniciarJornadaCommandSchema = z.object({
  conUbicacion: z.boolean().optional(),
  id: z.string().optional(),
  iniciadaEn: z.string().optional(),
})

export const IniciarPreparacionMasivaRequestSchema = z.object({
  ventaIds: z.array(z.string()).min(1).nullable().optional(),
})

export const IniciarPreparacionTransferenciaStockCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const ListaSurtidoPdfRequestSchema = z.object({
  ventaIds: z.array(z.string()).min(1).nullable().optional(),
})

export const ListaSurtidoTransferenciasPdfRequestSchema = z.object({
  transferenciaIds: z.array(z.string()).min(1).nullable().optional(),
})

export const MarcarLlegadasCommandSchema = z.object({
  llegoEn: z.string().nullable().optional(),
  paradaIds: z.array(z.string()).min(1).nullable().optional(),
})

export const MarcarNotificacionesLeidasCommandSchema = z.object({
  ids: z.array(z.string()).nullable().optional(),
  tipo: TipoNotificacionSchema.optional(),
})

export const EstadoOcurrenciaEventoSchema = z.enum(['Pagado', 'Omitido'])

export const MarcarOcurrenciaCommandSchema = z.object({
  estado: EstadoOcurrenciaEventoSchema.optional(),
  fechaReprogramada: z.string().nullable().optional(),
  montoReal: z.number().nullable().optional(),
})

export const MarcarParadaProveedorHechaCommandSchema = z.object({
  claveIdempotencia: z.string().max(200).nullable().optional(),
  resueltaEn: z.string().nullable().optional(),
})

export const MarcarParadaProveedorNoHechaCommandSchema = z.object({
  motivo: z.string().min(1).max(300).nullable().optional(),
  resueltaEn: z.string().nullable().optional(),
})

export const MarcarTransferenciaStockPreparadaCommandSchema = z.object({
  bultos: z.number().int().nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const MoverAcreditacionTarjetaCommandSchema = z.object({
  acreditacionTarjetaId: z.string().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  cuentaDestinoId: z.string().optional(),
  motivo: z.string().max(500).nullable().optional(),
})

export const OmitirMinimoSugeridoCommandSchema = z.object({
  depositoId: z.string().optional(),
  productoId: z.string().optional(),
})

export const PagarComisionVendedorCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  comprobanteUrl: z.string().nullable().optional(),
  cuentaOrigenId: z.string().nullable().optional(),
  depositoId: z.string().nullable().optional(),
  medioPagoId: z.string().optional(),
  moneda: z.string().nullable().optional(),
  monto: z.number().gt(0).optional(),
  numeroComprobante: z.string().min(1).max(100).nullable().optional(),
  observaciones: z.string().max(400).nullable().optional(),
  tipoCuenta: TipoCuentaSocioSchema.optional(),
  vendedorId: z.string().optional(),
})

export const PosponerParadaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  pasoEn: z.string().nullable().optional(),
})

export const ReabrirPeriodoFiscalCommandSchema = z.object({
  motivo: z.string().min(1).max(500).nullable().optional(),
  periodo: z.number().int().optional(),
})

export const ReabrirPresupuestoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  ventaId: z.string().optional(),
})

export const ReactivarSocioCommandSchema = z.object({
  cuit: z.string().nullable().optional(),
  direccion: z.string().nullable().optional(),
  nombreFantasia: z.string().max(160).nullable().optional(),
  socioId: z.string().optional(),
  telefono: z.string().nullable().optional(),
})

export const RechazarAutorizacionVentaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivoRechazo: z.string().min(1).max(500).nullable().optional(),
  ventaId: z.string().optional(),
  version: z.number().int().optional(),
})

export const RechazarChequeCommandSchema = z.object({
  chequeId: z.string().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
})

export const RechazarDevolucionRequestSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().nullable().optional(),
})

export const RechazarPedidoTransferenciaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().max(280).nullable().optional(),
  pedidoId: z.string().optional(),
})

export const RechazarRendicionChoferRequestSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().nullable().optional(),
})

export const RechazarTransferenciaEfectivoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  motivo: z.string().max(500).nullable().optional(),
  transferenciaId: z.string().optional(),
})

export const RecibirCompraCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  compraId: z.string().optional(),
  comprobante: ComprobanteCompraInputSchema.optional(),
  fechaFacturaProveedor: z.string().nullable().optional(),
  gastosOperativos: z.number().nullable().optional(),
  usuarioId: z.string().optional(),
})

export const LineaRecibidaSchema = z.object({
  cantidadRecibida: z.number().optional(),
  detalleId: z.string().optional(),
})

export const RecibirParcialCompraCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  comprobante: ComprobanteCompraInputSchema.optional(),
  fechaFacturaProveedor: z.string().nullable().optional(),
  lineas: z.array(LineaRecibidaSchema).nullable().optional(),
})

export const RecibirTransferenciaEfectivoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  transferenciaId: z.string().optional(),
})

export const RecibirTransferenciaStockCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  version: z.number().int().nullable().optional(),
})

export const RecibirTrasladoEfectivoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  movimientoId: z.string().optional(),
})

export const ReemplazarReglaComisionCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  id: z.string().optional(),
  motivo: z.string().max(200).nullable().optional(),
  porcentaje: z.number().optional(),
})

export const RegisterUserCommandSchema = z.object({
  apellido: z.string().min(1).max(50).nullable().optional(),
  confirmPassword: z.string().nullable().optional(),
  email: z.string().min(1).nullable().optional(),
  nombre: z.string().min(1).max(50).nullable().optional(),
  password: z.string().nullable().optional(),
})

export const RegistrarCaeFacturaCommandSchema = z.object({
  cae: z.string().min(1).nullable().optional(),
  caeVencimiento: z.string().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  fechaComprobante: z.string().optional(),
  id: z.string().optional(),
  numero: z.number().int().min(1).max(99999999).optional(),
})

export const LineaDevolucionInputSchema = z.object({
  cantidad: z.number().optional(),
  compraDetalleId: z.string().optional(),
})

export const RegistrarDevolucionProveedorCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  compraId: z.string().optional(),
  items: z.array(LineaDevolucionInputSchema).min(1).nullable().optional(),
  motivo: z.string().min(1).max(280).nullable().optional(),
  notaCredito: ComprobanteCompraInputSchema.optional(),
  version: z.number().int().nullable().optional(),
})

export const RegistrarDispositivoPushCommandSchema = z.object({
  plataforma: z.string().nullable().optional(),
  token: z.string().nullable().optional(),
})

export const RegistrarGastoCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  comprobante: ComprobanteCompraInputSchema.optional(),
  comprobanteUrl: z.string().nullable().optional(),
  cuentaOrigenId: z.string().nullable().optional(),
  depositoId: z.string().nullable().optional(),
  descripcion: z.string().min(1).max(200).nullable().optional(),
  fecha: z.string().nullable().optional(),
  medioPagoId: z.string().optional(),
  moneda: z.string().nullable().optional(),
  monto: z.number().gt(0).optional(),
  observaciones: z.string().max(2000).nullable().optional(),
  tipoCuenta: TipoCuentaSocioSchema.optional(),
  tipoGastoId: z.string().optional(),
  usuarioId: z.string().optional(),
})

export const MotivoMovimientoCajaSchema = z.enum([
  'RetiroDelDueno',
  'GastoChico',
  'CambioVuelto',
  'Aporte',
  'Otro',
])

export const TipoMovimientoCajaSchema = z.enum(['Ingreso', 'Egreso'])

export const RegistrarMovimientoCajaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  moneda: z.string().min(1).max(3).nullable().optional(),
  monto: z.number().gt(0).optional(),
  motivo: MotivoMovimientoCajaSchema.optional(),
  nota: z.string().max(500).nullable().optional(),
  tipo: TipoMovimientoCajaSchema.optional(),
  tipoCuenta: TipoCuentaSocioSchema.optional(),
})

export const RegistrarMovimientoEntreCuentasCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  cuentaDestinoId: z.string().nullable().optional(),
  cuentaOrigenId: z.string().optional(),
  moneda: z.string().nullable().optional(),
  monto: z.number().gt(0).optional(),
  observaciones: z.string().max(2000).nullable().optional(),
  retiradoPorNombre: z.string().nullable().optional(),
  retiradoPorUsuarioId: z.string().nullable().optional(),
  tipoMovimientoInternoId: z.string().optional(),
})

export const TipoAjusteManualVendedorSchema = z.enum(['Credito', 'Debito'])

export const RegistrarMovimientoManualVendedorCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  cuentaCorrienteId: z.string().optional(),
  moneda: z.string().nullable().optional(),
  monto: z.number().gt(0).optional(),
  motivo: z.string().min(1).max(400).nullable().optional(),
  tipo: TipoAjusteManualVendedorSchema.optional(),
})

export const ImputacionManualItemSchema = z.object({
  documentoId: z.string().optional(),
  monto: z.number().optional(),
})

export const RegistrarPagoCommandSchema = z.object({
  chequesAEndosar: z.array(z.string()).nullable().optional(),
  chequesPropiosEntregados: z.array(ChequeDetalleItemSchema).nullable().optional(),
  chequesRecibidos: z.array(ChequeDetalleItemSchema).nullable().optional(),
  claveIdempotencia: z.string().max(200).nullable().optional(),
  fechaOperacion: z.string().nullable().optional(),
  imputaciones: z.array(ImputacionManualItemSchema).nullable().optional(),
  medioPago: z.string().min(1).nullable().optional(),
  medioPagoId: z.string().nullable().optional(),
  moneda: z.string().nullable().optional(),
  monto: z.number().gt(0).optional(),
  referencia: z.string().max(500).nullable().optional(),
  socioComercialId: z.string().optional(),
  tipoCuenta: TipoCuentaSocioSchema.optional(),
  usuarioId: z.string().optional(),
})

export const PagoLineaInputSchema = z.object({
  chequesAEndosar: z.array(z.string()).nullable().optional(),
  chequesPropiosEntregados: z.array(ChequeDetalleItemSchema).nullable().optional(),
  chequesRecibidos: z.array(ChequeDetalleItemSchema).nullable().optional(),
  comprobanteUrl: z.string().nullable().optional(),
  cuentaClienteId: z.string().nullable().optional(),
  cuentaClienteInfo: z.string().nullable().optional(),
  cuentaPropiaId: z.string().nullable().optional(),
  medioPagoId: z.string().optional(),
  monto: z.number().optional(),
})

export const RegistrarPagoMultilineaCommandSchema = z.object({
  claveIdempotencia: z.string().max(200).nullable().optional(),
  comprobanteUrl: z.string().nullable().optional(),
  depositoId: z.string().nullable().optional(),
  fechaOperacion: z.string().nullable().optional(),
  imputaciones: z.array(ImputacionManualItemSchema).nullable().optional(),
  lineas: z.array(PagoLineaInputSchema).min(1).nullable().optional(),
  moneda: z.string().nullable().optional(),
  referencia: z.string().max(500).nullable().optional(),
  socioComercialId: z.string().optional(),
  tipoCuenta: TipoCuentaSocioSchema.optional(),
})

export const RegistrarPagoPorCuentaDeTercerosCommandSchema = z.object({
  claveIdempotencia: z.string().max(200).nullable().optional(),
  clienteId: z.string().optional(),
  fechaOperacion: z.string().nullable().optional(),
  imputacionesCompra: z.array(ImputacionManualItemSchema).nullable().optional(),
  imputacionesVenta: z.array(ImputacionManualItemSchema).nullable().optional(),
  moneda: z.string().min(1).nullable().optional(),
  monto: z.number().gt(0).optional(),
  proveedorId: z.string().optional(),
  referencia: z.string().max(200).nullable().optional(),
  tipoCuentaCliente: TipoCuentaSocioSchema.optional(),
  tipoCuentaProveedor: TipoCuentaSocioSchema.optional(),
})

export const PosicionViajeInputSchema = z.object({
  latitud: z.number().optional(),
  longitud: z.number().optional(),
  precisionMetros: z.number().nullable().optional(),
  registradaEn: z.string().optional(),
  velocidadKmh: z.number().nullable().optional(),
})

export const RegistrarPosicionesJornadaCommandSchema = z.object({
  posiciones: z.array(PosicionViajeInputSchema).min(1).nullable().optional(),
})

export const RegistrarPosicionesViajeCommandSchema = z.object({
  posiciones: z.array(PosicionViajeInputSchema).min(1).nullable().optional(),
})

export const BilleteContadoSchema = z.object({
  cantidad: z.number().int().optional(),
  denominacion: z.number().optional(),
})

export const ChequeAvisadoInputSchema = z.object({
  cheques: z.array(ChequeDetalleItemSchema).nullable().optional(),
  pagoLineaId: z.string().optional(),
  recibido: z.boolean().optional(),
})

export const ChequeRendidoInputSchema = z.object({
  chequeId: z.string().optional(),
  correccion: ChequeDetalleItemSchema.optional(),
  recibido: z.boolean().optional(),
})

export const TransferenciaRendidaInputSchema = z.object({
  cuentaPropiaId: z.string().nullable().optional(),
  pagoLineaId: z.string().optional(),
  proveedorDestinoId: z.string().nullable().optional(),
  verificada: z.boolean().optional(),
})

export const RendirCobrosChoferCommandSchema = z.object({
  cheques: z.array(ChequeRendidoInputSchema).nullable().optional(),
  chequesAvisados: z.array(ChequeAvisadoInputSchema).nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  conteoEfectivo: z.array(BilleteContadoSchema).nullable().optional(),
  depositoId: z.string().nullable().optional(),
  efectivoContado: z.number().min(0).optional(),
  hojaRutaId: z.string().optional(),
  motivoDiferencia: z.string().max(1000).nullable().optional(),
  observaciones: z.string().max(1000).nullable().optional(),
  otrosEfectivo: z.number().optional(),
  pagoIds: z.array(z.string()).nullable().optional(),
  transferencias: z.array(TransferenciaRendidaInputSchema).nullable().optional(),
})

export const ReordenarRutaRequestSchema = z.object({
  paradaIds: z.array(z.string()).nullable().optional(),
})

export const RepartirDevolucionRequestSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  reparto: z.array(NotaCreditoItemInputSchema).min(1).nullable().optional(),
})

export const MotivoNoCobroSchema = z.enum(['YaPago', 'NoPago', 'EstabaCerrado'])

export const ReportarNoCobroCommandSchema = z.object({
  motivo: MotivoNoCobroSchema.optional(),
  resueltaEn: z.string().nullable().optional(),
})

export const ReportarResultadoParadaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  entregado: z.boolean().optional(),
  evidenciaUrl: z.string().nullable().optional(),
  hojaDeRutaId: z.string().optional(),
  motivoRechazo: z.string().max(500).nullable().optional(),
  nombreReceptor: z.string().nullable().optional(),
  observaciones: z.string().max(500).nullable().optional(),
  paradaId: z.string().optional(),
  resueltaEn: z.string().nullable().optional(),
})

export const ReprogramarEntregaCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  nuevaFechaEntrega: z.string().optional(),
  ventaId: z.string().optional(),
})

export const ReprogramarTareaCommandSchema = z.object({
  deshacer: z.string().nullable().optional(),
  fecha: z.string().optional(),
  fechaOriginal: z.string().nullable().optional(),
  hora: z.string().nullable().optional(),
  motivo: z.string().nullable().optional(),
})

export const ResolverNotaCreditoCommandSchema = z.object({
  aprobar: z.boolean().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  motivoRechazo: z.string().nullable().optional(),
  notaCreditoId: z.string().optional(),
})

export const ResolucionSolicitudArcaSchema = z.enum(['Vincular', 'Ajeno'])

export const ResolverSolicitudArcaCommandSchema = z.object({
  motivo: z.string().min(1).max(500).nullable().optional(),
  resolucion: ResolucionSolicitudArcaSchema.optional(),
  solicitudId: z.string().optional(),
})

export const ResolverSolicitudCambioCommandSchema = z.object({
  aprobar: z.boolean().optional(),
  comentario: z.string().max(500).nullable().optional(),
  solicitudId: z.string().optional(),
})

export const RevertirEndosoEntregaChequesCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  confirmaRecuperoFisico: z.boolean().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
  pagoId: z.string().optional(),
})

export const PuntoDeRutaSchema = z.object({
  latitud: z.number().optional(),
  longitud: z.number().optional(),
})

export const RutaPorCallesQuerySchema = z.object({ puntos: z.array(PuntoDeRutaSchema).optional() })

export const SalidaSinFacturaRequestSchema = z.object({
  motivo: z.string().max(400).nullable().optional(),
})

export const SetPasswordRequestDtoSchema = z.object({
  confirmNewPassword: z.string().nullable().optional(),
  newPassword: z.string().nullable().optional(),
})

export const SimularComisionBorradorLineaDtoSchema = z.object({
  productoId: z.string().optional(),
  subtotal: z.number().optional(),
})

export const SimularComisionBorradorQuerySchema = z.object({
  cargoFlete: z.number().min(0).max(1000000000000).optional(),
  descuentoGeneral: z.number().min(0).max(100).optional(),
  fecha: z.string().nullable().optional(),
  lineas: z.array(SimularComisionBorradorLineaDtoSchema).min(1).optional(),
  monto: z.number().nullable().optional(),
  porcentajeComisionCedido: z.number().nullable().optional(),
  vendedorId: z.string().nullable().optional(),
})

export const OperacionDireccionEntregaSchema = z.enum(['Editar', 'Eliminar', 'HacerPrincipal'])

export const SolicitarCambioDireccionEntregaCommandSchema = z.object({
  datos: DatosDireccionEntregaDtoSchema.optional(),
  direccionId: z.string().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
  operacion: OperacionDireccionEntregaSchema.optional(),
  socioId: z.string().optional(),
})

export const SolicitarCambioSocioCommandSchema = z.object({
  cuit: z.string().nullable().optional(),
  direccion: z.string().nullable().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
  razonSocial: z.string().nullable().optional(),
  socioId: z.string().optional(),
})

export const SolicitarDevolucionCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  items: z.array(NotaCreditoItemInputSchema).min(1).nullable().optional(),
  motivo: z.string().min(1).max(500).nullable().optional(),
  ventaId: z.string().optional(),
})

export const SugerirRutaQuerySchema = z.object({
  depositoId: z.string().nullable().optional(),
  fechaSalida: z.string().optional(),
  paradas: z.array(ParadaRequestSchema).min(1).nullable().optional(),
})

export const SumarParadaCobroCommandSchema = z.object({
  clienteId: z.string().nullable().optional(),
  eventoCalendarioId: z.string().nullable().optional(),
})

export const TareaParadaProveedorSchema = z.enum(['Retirar', 'Pagar', 'Otro'])

export const SumarParadaProveedorCommandSchema = z.object({
  eventoCalendarioId: z.string().nullable().optional(),
  monto: z.number().nullable().optional(),
  proveedorId: z.string().nullable().optional(),
  tarea: TareaParadaProveedorSchema.optional(),
  texto: z.string().max(200).nullable().optional(),
})

export const TipoImportacionSchema = z.enum([
  'Socios',
  'Productos',
  'Compras',
  'Ventas',
  'Categorias',
  'ReglasComision',
])

export const ToggleProductoStatusCommandSchema = z.object({
  activo: z.boolean().optional(),
  productoId: z.string().optional(),
})

export const ToggleSocioStatusCommandSchema = z.object({
  id: z.string().optional(),
  usuarioId: z.string().optional(),
})

export const UbicacionDesdeLinkQuerySchema = z.object({
  texto: z.string().min(1).max(2000).nullable().optional(),
})

export const UbicacionDesdePlusCodeQuerySchema = z.object({
  codigo: z.string().min(1).max(100).nullable().optional(),
  localidad: z.string().max(100).nullable().optional(),
})

export const UnificarClientesCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  destinoId: z.string().optional(),
  origenId: z.string().optional(),
})

export const UpdateCategoriaCommandSchema = z.object({
  activo: z.boolean().optional(),
  id: z.string().optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
})

export const UpdateCompraCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  depositoId: z.string().optional(),
  descuentoPorcentaje: z.number().min(0).max(100).optional(),
  detalles: z.array(CompraDetalleDtoSchema).nullable().optional(),
  gastosOperativos: z.number().min(0).optional(),
  id: z.string().optional(),
  proveedorId: z.string().optional(),
  usuarioGeneradorId: z.string().optional(),
  version: z.number().int().nullable().optional(),
})

export const CondicionFiscalEmpresaSchema = z.enum(['ResponsableInscripto', 'Monotributo'])

export const UpdateCondicionFiscalEmpresaCommandSchema = z.object({
  condicionFiscal: CondicionFiscalEmpresaSchema.optional(),
})

export const UpdateContactoPublicoCommandSchema = z.object({
  direccion: z.string().nullable().optional(),
  horario: z.string().nullable().optional(),
  instagramUrl: z.string().nullable().optional(),
  telefonoPedidos: z.string().nullable().optional(),
  whatsapp: z.string().nullable().optional(),
})

export const UpdateCuentaCarteraChequesCommandSchema = z.object({
  cuentaCarteraChequesId: z.string().nullable().optional(),
})

export const TitularCuentaCorrienteSchema = z.enum(['Cliente', 'Proveedor', 'Vendedor', 'Propia'])

export const CambioDeTitularSchema = z.object({
  socioComercialId: z.string().nullable().optional(),
  tipo: TitularCuentaCorrienteSchema.optional(),
  vendedorId: z.string().nullable().optional(),
})

export const UpdateCuentaCorrienteCommandSchema = z.object({
  claveIdempotencia: z.string().nullable().optional(),
  depositoId: z.string().nullable().optional(),
  depositoIds: z.array(z.string()).nullable().optional(),
  esPrincipal: z.boolean().nullable().optional(),
  nombre: z.string().nullable().optional(),
  rowVersion: z.number().int().optional(),
  titular: CambioDeTitularSchema.optional(),
})

export const UpdateDatosEmpresaCommandSchema = z.object({
  cuit: z.string().nullable().optional(),
  domicilioComercial: z.string().nullable().optional(),
  domicilioDeposito: z.string().nullable().optional(),
  domicilioFiscal: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  ingresosBrutos: z.string().nullable().optional(),
  inicioActividades: z.string().nullable().optional(),
  nombreFantasia: z.string().nullable().optional(),
  razonSocial: z.string().nullable().optional(),
  telefono: z.string().nullable().optional(),
})

export const UpdateDepositoCommandSchema = z.object({
  activo: z.boolean().optional(),
  calle: z.string().max(120).nullable().optional(),
  codigoPostal: z.string().nullable().optional(),
  direccion: z.string().max(250).nullable().optional(),
  formaVenta: FormaVentaDepositoSchema.optional(),
  id: z.string().optional(),
  latitude: z.number().nullable().optional(),
  listaPrecioId: z.string().nullable().optional(),
  localidad: z.string().max(100).nullable().optional(),
  longitude: z.number().nullable().optional(),
  nombre: z.string().min(1).max(100).nullable().optional(),
  numero: z.string().max(10).nullable().optional(),
  provincia: ProvinciaSchema.optional(),
})

export const UpdateDiasEntregaCommandSchema = z.object({
  domingo: z.boolean().optional(),
  jueves: z.boolean().optional(),
  lunes: z.boolean().optional(),
  martes: z.boolean().optional(),
  miercoles: z.boolean().optional(),
  sabado: z.boolean().optional(),
  viernes: z.boolean().optional(),
})

export const UpdateEtiquetaPiezaCommandSchema = z.object({
  altoMm: z.number().min(60).max(200).optional(),
  anchoMm: z.number().min(90).max(150).optional(),
  conLineaDeCorte: z.boolean().optional(),
})

export const UpdateExigirFotoRemitoAlEntregarCommandSchema = z.object({
  exigirFotoRemitoAlEntregar: z.boolean().nullable().optional(),
})

export const UpdateFraganciaCommandSchema = z.object({
  activo: z.boolean().optional(),
  id: z.string().optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
})

export const UpdateMargenMinimoCommandSchema = z.object({
  nuevoMargen: z.number().min(0).lt(1).optional(),
})

export const UpdateMedioPagoCommandSchema = z.object({
  activo: z.boolean().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  comisionPorcentaje: z.number().min(0).max(100).optional(),
  cuentaPropiaDefaultId: z.string().nullable().optional(),
  diasAcreditacion: z.number().int().min(0).optional(),
  id: z.string().optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
  requiereCaja: z.boolean().optional(),
})

export const UpdateParametrosCostoCommandSchema = z.object({
  absorcionVentanaDias: z.number().int().min(1).optional(),
  costoFleteCompraPct: z.number().min(0).optional(),
  margenAltoPct: z.number().gt(0).lt(100).optional(),
  margenObjetivoPct: z.number().gt(0).lt(100).optional(),
  percepcionesPct: z.number().min(0).optional(),
  pisoRentableExigidoDesde: z.string().nullable().optional(),
  umbralDesvioRatioPct: z.number().min(0).max(9999.99).optional(),
  ventanaPricingMeses: z.number().int().min(3).max(24).optional(),
})

export const UpdateParametrosItinerarioCommandSchema = z.object({
  horaSalidaPorDefecto: z.string().nullable().optional(),
  minutosServicioPorParada: z.number().int().min(0).max(240).optional(),
  multiplicadorTrafico: z.number().min(1).max(3).optional(),
  velocidadPromedioKmH: z.number().int().min(5).max(120).optional(),
})

export const UpdatePermissionRequestSchema = z.object({
  canCreate: z.boolean().optional(),
  canDelete: z.boolean().optional(),
  canRead: z.boolean().optional(),
  canUpdate: z.boolean().optional(),
  module: z.string().nullable().optional(),
})

export const UpdateProductoCommandSchema = z.object({
  activo: z.boolean().nullable().optional(),
  alicuotaIva: z.number().int().nullable().optional(),
  bultoContenido: z.number().optional(),
  bultoMadreContenido: z.number().nullable().optional(),
  categoriaId: z.string().nullable().optional(),
  codigoArba: z.string().max(6).nullable().optional(),
  codigoBarra: z.string().max(64).nullable().optional(),
  codigoPropio: z.string().nullable().optional(),
  codigoProveedor: z.string().max(100).nullable().optional(),
  cotUmbralPropioKg: z.number().nullable().optional(),
  descripcion: z.string().nullable().optional(),
  esCargaMasiva: z.boolean().optional(),
  fraccionMinimaVenta: z.string().nullable().optional(),
  id: z.string().optional(),
  imageUrl: z.string().nullable().optional(),
  marca: z.string().max(100).nullable().optional(),
  markupPorcentaje: z.number().min(0).max(100000).nullable().optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
  pesoKg: z.number().nullable().optional(),
  precioCompraBase: z.number().min(0).optional(),
  stockMinimo: z.number().int().nullable().optional(),
  ubicacionDeposito: z.string().nullable().optional(),
  unidadArba: z.string().max(3).nullable().optional(),
  unidadMedida: z.string().nullable().optional(),
  ventaMinimaUnidades: z.number().optional(),
})

export const UpdateSocioCommandSchema = z.object({
  calle: z.string().max(120).nullable().optional(),
  codigoPostal: z.string().nullable().optional(),
  condicionIva: z.string().nullable().optional(),
  condicionIvaId: z.number().int().nullable().optional(),
  condicionPago: CondicionPagoDtoSchema.optional(),
  condicionesPagoCliente: z.array(CondicionPagoClienteDtoSchema).nullable().optional(),
  cuit: z.string().nullable().optional(),
  direccion: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  franjaEntrega: z.array(FranjaHorariaDtoSchema).nullable().optional(),
  horario: z.array(FranjaHorariaDtoSchema).nullable().optional(),
  id: z.string().optional(),
  latitud: z.number().nullable().optional(),
  limpiarCondicionIva: z.boolean().optional(),
  localidad: z.string().max(100).nullable().optional(),
  longitud: z.number().nullable().optional(),
  nombreContacto: z.string().max(160).nullable().optional(),
  nombreFantasia: z.string().max(160).nullable().optional(),
  numero: z.string().max(10).nullable().optional(),
  plusCode: z.string().max(100).nullable().optional(),
  provincia: ProvinciaSchema.optional(),
  razonSocial: z.string().min(1).nullable().optional(),
  telefono: z.string().nullable().optional(),
  topeCredito: TopeCreditoDtoSchema.optional(),
  usuarioId: z.string().optional(),
})

export const UpdateTipoGastoCommandSchema = z.object({
  activo: z.boolean().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  id: z.string().optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
})

export const UpdateTipoMovimientoInternoCommandSchema = z.object({
  activo: z.boolean().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  id: z.string().optional(),
  nombre: z.string().min(1).max(150).nullable().optional(),
})

export const UpdateUserCommandSchema = z.object({
  apellido: z.string().min(1).max(50).nullable().optional(),
  depositoId: z.string().nullable().optional(),
  email: z.string().min(1).nullable().optional(),
  id: z.string().optional(),
  nombre: z.string().min(1).max(50).nullable().optional(),
  quitarDeposito: z.boolean().optional(),
  role: z.string().nullable().optional(),
})

export const UpdateVehiculoCommandSchema = z.object({
  capacidadCargaKg: z.number().gt(0).optional(),
  id: z.string().optional(),
  modelo: z.string().min(1).max(100).nullable().optional(),
  patente: z.string().min(1).max(20).nullable().optional(),
  transportistaCuit: z.string().nullable().optional(),
  transportistaRazonSocial: z.string().nullable().optional(),
})

export const UpdateVentaCommandItemDtoSchema = z.object({
  cantidad: z.number().gt(0).optional(),
  descuentoPorcentaje: z.number().min(0).max(100).optional(),
  productoId: z.string().optional(),
})

export const UpdateVentaCommandSchema = z.object({
  cargoFlete: z.number().min(0).nullable().optional(),
  claveIdempotencia: z.string().nullable().optional(),
  conFactura: z.boolean().nullable().optional(),
  condicionPago: CondicionPagoDtoSchema.optional(),
  descuentoGeneral: z.number().min(0).max(100).optional(),
  direccionEntregaId: z.string().nullable().optional(),
  fechaEntrega: z.string().nullable().optional(),
  id: z.string().optional(),
  items: z.array(UpdateVentaCommandItemDtoSchema).nullable().optional(),
  metodoEntrega: MetodoEntregaSchema.optional(),
  motivoVentaSinStock: z.string().max(500).nullable().optional(),
  observaciones: z.string().max(500).nullable().optional(),
  porcentajeComisionCedido: z.number().nullable().optional(),
  tipoOperacion: TipoOperacionVentaSchema.optional(),
  usuarioModificadorId: z.string().optional(),
  version: z.number().int().optional(),
})

export const UpdateVentaConFacturaPorDefectoCommandSchema = z.object({
  ventaConFacturaPorDefecto: z.boolean().nullable().optional(),
})

export const PuestoDetalleInputSchema = z.object({
  canCreate: z.boolean().optional(),
  canDelete: z.boolean().optional(),
  canRead: z.boolean().optional(),
  canUpdate: z.boolean().optional(),
  module: z.string().nullable().optional(),
})

export const UpsertPuestoRequestSchema = z.object({
  activo: z.boolean().optional(),
  descripcion: z.string().nullable().optional(),
  detalles: z.array(PuestoDetalleInputSchema).nullable().optional(),
  nombre: z.string().min(1).nullable().optional(),
})

export const UpsertVendedorLimitesRequestDtoSchema = z.object({
  comisionActiva: z.boolean().optional(),
  depositoId: z.string().nullable().optional(),
  listaPrecioId: z.string().nullable().optional(),
  moneda: z.string().nullable().optional(),
  montoMaximoOperacion: z.number().min(0).optional(),
  porcentajeComision: z.number().min(0).max(100).optional(),
  porcentajeDescuentoMaximo: z.number().min(0).max(100).optional(),
  puedeVenderSinStock: z.boolean().optional(),
})

export const ItemStockFiscalDtoSchema = z.object({
  cantidad: z.number().optional(),
  productoId: z.string().optional(),
})

export const VerificarStockFiscalVentaQuerySchema = z.object({
  items: z.array(ItemStockFiscalDtoSchema).nullable().optional(),
})

export const VistaPreviaLineaQuerySchema = z.object({
  cantidad: z.number().gt(0).optional(),
  depositoId: z.string().nullable().optional(),
  descuentoGeneral: z.number().min(0).max(100).optional(),
  descuentoPorcentaje: z.number().min(0).max(100).optional(),
  productoId: z.string().optional(),
})
