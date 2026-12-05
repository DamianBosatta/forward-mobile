import React from 'react'
import { Alert, Linking } from 'react-native'
import { render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { formatImporte } from '@/core/ui/fw'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { DetalleVenta } from '../../components/DetalleVenta'

const mockGet = jest.fn()
const mockPost = jest.fn()
const mockPut = jest.fn()
const mockDelete = jest.fn()
jest.mock('@/core/api/client', () => ({
  ...jest.requireActual('@/core/api/client'),
  API_URL: 'https://api',
  api: {
    get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a),
    put: (...a: unknown[]) => mockPut(...a), delete: (...a: unknown[]) => mockDelete(...a),
  },
}))
const mockShare = jest.fn()
jest.mock('@/features/pedidos/lib/sharePdf', () => ({ sharePdf: (...a: unknown[]) => mockShare(...a) }))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }) }))
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
jest.setTimeout(20000)

const cabecera = (o: Record<string, unknown> = {}) => ({
  id: 'v9', codigoPedido: 'A00419', clienteId: 'c7', clienteNombre: 'Abel SRL', clienteTelefono: '011 4321-5678', vendedorId: 'u1',
  vendedorNombre: 'Emanuel Parraquini', estado: 3, tipoOperacion: 2, version: 3, fecha: new Date().toISOString(),
  fechaEntrega: '2026-10-22T00:00:00', conFactura: true, metodoEntregaNombre: 'LogisticaPropia',
  subtotalBrutoAmount: 85438.26, porcentajeDescuento: 0, montoDescuentoAmount: 0, cargoFleteAmount: 3300.63, totalAmount: 88738.89, ...o,
})
const detalles = [
  { id: 'i1', productoNombre: 'Pala c/Cabo Fija LP', cantidad: 12, precioUnitario: 2496, subtotal: 29952, porcentajeDescuentoItem: 0 },
  { id: 'i2', productoNombre: 'Make Lavajean', cantidad: 6, precioUnitario: 2271.25, subtotal: 13627.5, porcentajeDescuentoItem: 0 },
]
let mockVenta: { venta: ReturnType<typeof cabecera>; detalles: typeof detalles; bultos: never[] }
const socio = { id: 'c7', direccion: 'Tarantino 1898', nombreFantasia: 'Autoservicio Abel', telefono: '221 555-0182', deudaVencidaAmount: 84300 }
type Permisos = Record<string, Record<string, boolean>>
const TODOS: Permisos = { MOD_VENTAS: { canRead: true, canCreate: true, canUpdate: true, canDelete: true }, MOD_PAGOS: { canRead: true, canCreate: true } }
const permisos = (p: Permisos = TODOS) =>
  useAuthStore.setState({ user: { id: 'u1', roles: ['Vendedor'], permissions: Object.entries(p).map(([module, v]) => ({ module, ...v })) } as never })
const venta = (o: Record<string, unknown> = {}) => { mockVenta = { venta: cabecera(o), detalles, bultos: [] } }

function pantalla(onVolver?: () => void) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><DetalleVenta id="v9" onVolver={onVolver} /></QueryClientProvider>)
}

beforeEach(() => {
  mockDims.mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 })
  permisos()
  venta()
  for (const m of [mockPush, mockPost, mockPut, mockDelete, mockShare]) m.mockReset()
  mockPost.mockResolvedValue(true)
  mockPut.mockResolvedValue(undefined)
  mockDelete.mockResolvedValue(undefined)
  mockShare.mockResolvedValue({ ok: true })
  mockGet.mockReset().mockImplementation((url: string) => {
    if (url === '/api/v1/Ventas/v9') return Promise.resolve(mockVenta)
    if (url === '/api/v1/socios-comerciales/c7') return Promise.resolve(socio)
    if (url === '/api/v1/Ventas/v9/pagos') return Promise.resolve({ ventaId: 'v9', total: 88738.89, montoPagado: 0, saldoPendiente: 88738.89, estadoPago: 'Pendiente', imputaciones: [] })
    return Promise.resolve(undefined)
  })
})

describe('R1 · detalle del pedido (ResVentaDetalle, TV7)', () => {
  it('muestra número, cliente, línea de tiempo, entrega, factura, líneas, flete y total', async () => {
    pantalla()
    expect(await screen.findByText('Pedido A00419')).toBeTruthy()
    // MV-05: el cliente se identifica por la dirección y el nombre va en una línea aparte (dos líneas, no una con punto medio).
    expect(await screen.findByText('Tarantino 1898\nAutoservicio Abel')).toBeTruthy()
    expect(screen.getByLabelText('Estado del pedido')).toBeTruthy()
    expect(screen.getByText('Preparando')).toBeTruthy()
    expect(screen.getByText('Entrega')).toBeTruthy()
    expect(screen.getByText('Con factura')).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Productos' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Entrega y factura' })).toBeTruthy()
    expect(screen.getByText('Pala c/Cabo Fija LP')).toBeTruthy()
    expect(screen.getByText('12 × $ 2.496,00')).toBeTruthy()
    expect(screen.getByText('$ 29.952,00')).toBeTruthy()
    expect(screen.getByText('Flete')).toBeTruthy()
    expect(screen.getByLabelText(/^Total: /)).toBeTruthy()
  })

  describe('MF-01 · estado de pago y factura vigente, solo lectura', () => {
    const conPagos = (estadoPago: string) => mockGet.mockImplementation((url: string) => Promise.resolve(
      url === '/api/v1/Ventas/v9' ? mockVenta : url === '/api/v1/socios-comerciales/c7' ? socio
        : url === '/api/v1/Ventas/v9/pagos' ? { ventaId: 'v9', total: 88738.89, montoPagado: 0, saldoPendiente: 88738.89, estadoPago, imputaciones: [] } : undefined))

    it('muestra el estado de pago tal como lo manda el servidor', async () => {
      venta({ estado: 'Entregada' })
      conPagos('Parcial')
      pantalla()
      expect(await screen.findByText('Estado de pago')).toBeTruthy()
      expect(screen.getByText('Parcial')).toBeTruthy()
    })

    it('un pedido sin entregar con estado Historica no muestra estado de pago', async () => {
      venta({ estado: 'Confirmada' })
      conPagos('Historica')
      pantalla()
      await screen.findByText('Pedido A00419')
      expect(screen.queryByText('Estado de pago')).toBeNull()
    })

    it('muestra el número y el estado de la factura vigente', async () => {
      venta({ facturaVigente: { id: 'f1', estado: 'Registrada', numero: '0001-00001234' } })
      pantalla()
      expect(await screen.findByText('Factura')).toBeTruthy()
      expect(screen.getByText('0001-00001234 · Registrada')).toBeTruthy()
    })

    it('sin factura vigente no hay tarjeta "Factura"', async () => {
      pantalla()
      await screen.findByText('Pedido A00419')
      expect(screen.queryByText('Factura')).toBeNull()
    })

    it('no escribe nada: solo lecturas', async () => {
      venta({ estado: 'Entregada', facturaVigente: { id: 'f1', estado: 'Registrada', numero: '0001-00001234' } })
      conPagos('Pagada')
      pantalla()
      await screen.findByText('Estado de pago')
      expect(mockPost).not.toHaveBeenCalled()
      expect(mockPut).not.toHaveBeenCalled()
      expect(mockDelete).not.toHaveBeenCalled()
    })
  })

  it('IVA encima del neto: con IVA muestra neto, IVA por alícuota (el porcentaje, no el enum) y el total del servidor', async () => {
    venta({ totalNetoAmount: 73336.5, ivaAmount: 15400.67, totalAmount: 88737.17,
      ivaPorAlicuota: [{ alicuota: 'Iva21', porcentaje: 21, neto: 73336.5, iva: 15400.67 }] })
    pantalla()
    expect(await screen.findByText('Neto')).toBeTruthy()
    expect(screen.getByText('IVA 21 %')).toBeTruthy()
    expect(screen.queryByText(/Iva21/)).toBeNull()
    expect(screen.getByLabelText('Total: $ 88.737,17')).toBeTruthy()
  })

  it('IVA encima del neto: sin IVA (régimen viejo) un solo total, sin filas de neto ni IVA', async () => {
    venta({ totalNetoAmount: 88738.89, ivaAmount: 0, ivaPorAlicuota: [] })
    pantalla()
    expect(await screen.findByText('Pedido A00419')).toBeTruthy()
    expect(screen.queryByText('Neto')).toBeNull()
    expect(screen.queryByText(/^IVA/)).toBeNull()
  })

  it('muestra la condición de pago elegida en la venta', async () => {
    venta({ condicionPago: { tipo: 'DiasDesdeEntrega', dias: 15 } })
    pantalla()
    await screen.findByText('Pedido A00419')
    expect(screen.getByText('Condición de pago')).toBeTruthy()
    expect(screen.getByText('Cuenta corriente, 15 días desde la entrega')).toBeTruthy()
  })

  it('MV-2: el Total va antes que el Cobro', async () => {
    const pagos = {
      ventaId: 'v9', total: 88738.89, montoPagado: 40000, saldoPendiente: 48738.89, estadoPago: 'Parcial',
      imputaciones: [{ numeroPago: 'P-1', medioPago: 'Efectivo', cuentaNombre: null, monto: 40000, fechaImputacion: '2026-10-30T15:00:00Z', origen: 'AutomaticaFifo' }],
    }
    mockGet.mockImplementation((url: string) => Promise.resolve(
      url === '/api/v1/Ventas/v9' ? mockVenta : url === '/api/v1/socios-comerciales/c7' ? socio : url === '/api/v1/Ventas/v9/pagos' ? pagos : undefined))
    pantalla()
    const cobro = await screen.findByRole('header', { name: 'Cobro' })
    const total = screen.getByText('Total')
    const todo = JSON.stringify(screen.toJSON())
    expect(todo.indexOf('"Total"')).toBeGreaterThan(-1)
    expect(todo.indexOf('"Total"')).toBeLessThan(todo.indexOf('"Cobro"'))
    expect(total).toBeTruthy()
    expect(cobro).toBeTruthy()
  })

  it('sin cobros no hay tarjeta "Cobro"', async () => {
    pantalla()
    await screen.findByText('Pedido A00419')
    expect(screen.queryByRole('header', { name: 'Cobro' })).toBeNull()
  })

  it('con cobros muestra la tarjeta "Cobro": fecha y medio, importe y saldo; las notas de crédito no son cobros', async () => {
    const pagos = {
      ventaId: 'v9', total: 88738.89, montoPagado: 40000, saldoPendiente: 48738.89, estadoPago: 'Parcial',
      imputaciones: [
        { numeroPago: 'P-1', medioPago: 'Transferencia', cuentaNombre: 'Banco Galicia', monto: 40000, fechaImputacion: '2026-10-30T15:00:00Z', origen: 'AutomaticaFifo' },
        { numeroPago: 'P-2', medioPago: 'Efectivo', cuentaNombre: null, monto: 1000, fechaImputacion: '2026-10-30T15:00:00Z', origen: 'AutomaticaFifo' },
        { numeroPago: 'NC-1', medioPago: 'NotaCredito', monto: 500, fechaImputacion: '2026-10-30T15:00:00Z', origen: 'NotaCredito' },
      ],
    }
    mockGet.mockImplementation((url: string) => Promise.resolve(
      url === '/api/v1/Ventas/v9' ? mockVenta : url === '/api/v1/socios-comerciales/c7' ? socio : url === '/api/v1/Ventas/v9/pagos' ? pagos : undefined))
    pantalla()
    expect(await screen.findByRole('header', { name: 'Cobro' })).toBeTruthy()
    expect(screen.getByText('Cobrado 30/10 · Transferencia · Banco Galicia')).toBeTruthy()
    expect(screen.getByText('Cobrado 30/10 · Efectivo')).toBeTruthy()
    expect(screen.getByText(formatImporte(40000))).toBeTruthy()
    expect(screen.queryByText(/NotaCredito/)).toBeNull()
    expect(screen.getByText('Saldo')).toBeTruthy()
    expect(screen.getByText(formatImporte(48738.89))).toBeTruthy()
  })

  it('un pedido que ya se prepara no se edita y dice por qué; anular sigue disponible', async () => {
    pantalla()
    await screen.findByText('Pedido A00419')
    expect(screen.getByText('Ya lo están preparando: no se puede editar. Para cambiarlo, hablá con el depósito.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Anular' })).toBeEnabled()
  })

  it('confirmado con MOD_VENTAS modificar: se edita (venta nueva en modo editar)', async () => {
    venta({ estado: 2 })
    pantalla()
    await userEvent.press(await screen.findByRole('button', { name: 'Editar' }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/nueva?editar=v9')
  })

  it('En ruta: Anular queda deshabilitado con el motivo a la vista', async () => {
    venta({ estado: 5 })
    pantalla()
    await screen.findByText('Pedido A00419')
    expect(screen.getByRole('button', { name: 'Anular' })).toBeDisabled()
    expect(screen.getByText('No se puede anular: el pedido está en ruta.')).toBeTruthy()
  })

  it('MV-18: En ruta, el motivo de no editar dice "en ruta", sin mandar al depósito', async () => {
    venta({ estado: 5 })
    pantalla()
    await screen.findByText('Pedido A00419')
    expect(screen.getByText('No se puede editar: el pedido está en ruta.')).toBeTruthy()
    expect(screen.queryByText(/hablá con el depósito/)).toBeNull()
  })

  it('sin MOD_VENTAS borrar no hay Anular ni motivo', async () => {
    permisos({ ...TODOS, MOD_VENTAS: { canRead: true, canUpdate: true } })
    venta({ estado: 5 })
    pantalla()
    await screen.findByText('Pedido A00419')
    expect(screen.queryByRole('button', { name: 'Anular' })).toBeNull()
    expect(screen.queryByText('No se puede anular: el pedido está en ruta.')).toBeNull()
  })

  it('Cobrar lleva al cobro del cliente (flujo de cuentas) y pide MOD_PAGOS leer y crear', async () => {
    const r = pantalla()
    await userEvent.press(await screen.findByRole('button', { name: 'Cobrar' }))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/cuentas/cobro', params: { socioId: 'c7' } })
    r.unmount()
    permisos({ MOD_VENTAS: TODOS.MOD_VENTAS!, MOD_PAGOS: { canRead: true } })
    pantalla()
    await screen.findByText('Pedido A00419')
    expect(screen.queryByRole('button', { name: 'Cobrar' })).toBeNull()
  })

  it('PDF comparte el de la venta; WhatsApp abre el chat con el texto de la web', async () => {
    const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    pantalla()
    await userEvent.press(await screen.findByRole('button', { name: 'PDF' }))
    await waitFor(() => expect(mockShare).toHaveBeenCalled())
    await userEvent.press(screen.getByRole('button', { name: 'WhatsApp' }))
    expect(abrir).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/5491143215678\?text=Hola!/))
    expect(decodeURIComponent(String(abrir.mock.calls[0]![0])).replace(/\u00a0/g, ' ')).toContain('Total: $ 88.738,89.')
    abrir.mockRestore()
  })

  it('embebido en la tablet, volver cierra el panel', async () => {
    const cerrar = jest.fn()
    pantalla(cerrar)
    await userEvent.press(await screen.findByLabelText('Volver'))
    expect(cerrar).toHaveBeenCalled()
  })
})

describe('R4 · anular igual que la web (sin motivo)', () => {
  it('muestra la confirmación de la web y no pide motivo', async () => {
    pantalla()
    await userEvent.press(await screen.findByRole('button', { name: 'Anular' }))
    expect(await screen.findByText('¿Deseas anular esta venta? Se liberará el stock reservado.')).toBeTruthy()
    expect(screen.queryByText('¿Por qué? (obligatorio)')).toBeNull()
    expect(screen.queryByRole('radio')).toBeNull()
    expect(screen.getByRole('button', { name: 'Anular Venta' })).toBeEnabled()
  })

  it('al confirmar manda "Cancelación manual" y la versión', async () => {
    pantalla()
    await userEvent.press(await screen.findByRole('button', { name: 'Anular' }))
    await userEvent.press(await screen.findByRole('button', { name: 'Anular Venta' }))
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('/api/v1/Ventas/v9', { version: 3, motivoAnulacion: 'Cancelación manual', claveIdempotencia: expect.stringMatching(/^mobile-/) }))
  })

  it('"Cancelar" cierra sin anular', async () => {
    pantalla()
    await userEvent.press(await screen.findByRole('button', { name: 'Anular' }))
    await userEvent.press(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(mockDelete).not.toHaveBeenCalled()
  })
})

describe('R2 · presupuesto (ResPresupuesto)', () => {
  beforeEach(() => venta({ estado: 1, tipoOperacion: 1, codigoPedido: null }))

  it('Pasar a pedido pide confirmación y convierte con la versión', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botones) => { botones?.find((b) => b.text === 'Pasar a pedido')?.onPress?.() })
    pantalla()
    await userEvent.press(await screen.findByRole('button', { name: 'Pasar a pedido' }))
    await waitFor(() => expect(mockPut).toHaveBeenCalledWith('/api/v1/Ventas/v9/convertir-a-pedido', { ventaId: 'v9', version: 3, usuarioGeneradorId: 'u1', claveIdempotencia: expect.any(String) }))
    alerta.mockRestore()
  })

  it('avisa que no reserva stock, que vence el día que manda el servidor y no ofrece cobrar', async () => {
    venta({ estado: 1, tipoOperacion: 1, codigoPedido: null, fechaVencimientoPresupuesto: '2026-12-15T13:00:00Z' })
    pantalla()
    expect(await screen.findByText(/Un presupuesto no reserva stock/)).toBeTruthy()
    expect(screen.getByText(/Vence el 15\/12\/2026\. Si no lo pasás a pedido, queda vencido\./)).toBeTruthy()
    expect(screen.queryByText(/45 d[ií]as/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cobrar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Editar' })).toBeTruthy()
  })

  it('sin fecha del servidor (API vieja) avisa sin fecha ni número', async () => {
    venta({ estado: 1, tipoOperacion: 1, codigoPedido: null, fechaVencimientoPresupuesto: null })
    pantalla()
    expect(await screen.findByText(/Si no lo pasás a pedido, vence\. Un presupuesto no reserva stock\./)).toBeTruthy()
    expect(screen.queryByText(/Vence el/)).toBeNull()
  })

  it('sin MOD_VENTAS modificar no hay Pasar a pedido ni Editar', async () => {
    permisos({ MOD_VENTAS: { canRead: true, canDelete: true } })
    pantalla()
    await screen.findByText(/Un presupuesto no reserva stock/)
    expect(screen.queryByRole('button', { name: 'Pasar a pedido' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
  })

  it('vencido: el botón dice Reabrir y el aviso no repite el plazo', async () => {
    venta({ estado: 10, tipoOperacion: 1, codigoPedido: null })
    pantalla()
    expect(await screen.findByText(/Venció\. Reabrilo y vuelve a correr el plazo\. Un presupuesto no reserva stock\./)).toBeTruthy()
    expect(screen.queryByText(/45 d[ií]as/)).toBeNull()
    await userEvent.press(await screen.findByRole('button', { name: 'Reabrir' }))
    expect(screen.queryByRole('button', { name: 'Pasar a pedido' })).toBeNull()
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/v9/reabrir', { claveIdempotencia: expect.stringMatching(/^mobile-./) }))
  })
})

describe('R3 · rechazado (ResRechazada, TV8)', () => {
  beforeEach(() => venta({
    estado: 11, motivoRechazoAutorizacion: 'Cobrar lo vencido antes de entregar', autorizadoPor: 'Marta G.', motivoPendienteAutorizacion: 16 | 32,
    fechaModificacion: new Date().toISOString(),
  }))

  it('muestra el motivo del rechazo, quién lo decidió y por qué esperaba', async () => {
    pantalla()
    expect(await screen.findByText('Rechazado por gestión')).toBeTruthy()
    expect(screen.getByText('“Cobrar lo vencido antes de entregar”')).toBeTruthy()
    expect(screen.getByText(/Marta G\./)).toBeTruthy()
    expect(screen.getByText(/Deuda vencida/)).toBeTruthy()
    expect(screen.getByText('Un pedido rechazado ya no se puede editar: queda como registro para vos y para gestión.')).toBeTruthy()
  })

  it('no se edita, pero se puede anular', async () => {
    pantalla()
    await screen.findByText('Rechazado por gestión')
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Anular' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Armar uno nuevo igual/ })).toBeTruthy()
  })

  it('sin MOD_VENTAS borrar no ofrece anular', async () => {
    permisos({ ...TODOS, MOD_VENTAS: { canRead: true, canCreate: true, canUpdate: true } })
    pantalla()
    await screen.findByText('Rechazado por gestión')
    expect(screen.queryByRole('button', { name: 'Anular' })).toBeNull()
  })

  it('¿Qué hacés ahora?: cobrar lo vencido, armar uno nuevo igual y llamar al cliente', async () => {
    const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    pantalla()
    await userEvent.press(await screen.findByRole('button', { name: /Cobrar lo vencido/ }))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/cuentas/cobro', params: { socioId: 'c7' } })
    await userEvent.press(screen.getByRole('button', { name: /Armar uno nuevo igual/ }))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/ventas/nueva?duplicar=v9')
    await userEvent.press(screen.getByRole('button', { name: /Llamar al cliente/ }))
    expect(abrir).toHaveBeenCalledWith('tel:2215550182')
    abrir.mockRestore()
  })

  it('sin MOD_VENTAS crear no ofrece armar uno nuevo; sin MOD_PAGOS no ofrece cobrar', async () => {
    permisos({ MOD_VENTAS: { canRead: true }, MOD_PAGOS: { canRead: true } })
    pantalla()
    await screen.findByText('Rechazado por gestión')
    expect(screen.queryByRole('button', { name: /Armar uno nuevo igual/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Cobrar lo vencido/ })).toBeNull()
  })
})

describe.each(['light', 'dark'])('R5 · motivo de la autorización en el detalle (%s)', () => {
  const MOTIVO = 'Autorizada por Marta G. Deuda vencida. Cambios: Pala c/Cabo Fija LP 10 → 9'

  it('lo muestra con su rótulo cuando viene con texto', async () => {
    venta({ motivoAutorizacion: MOTIVO })
    pantalla()
    expect(await screen.findByText('Motivo de la autorización')).toBeTruthy()
    expect(screen.getByText(MOTIVO)).toBeTruthy()
  })

  it.each([[null], [''], ['   ']])('no muestra el bloque con %p', async (motivo) => {
    venta({ motivoAutorizacion: motivo })
    pantalla()
    await screen.findByText('Pedido A00419')
    expect(screen.queryByText('Motivo de la autorización')).toBeNull()
  })
})

describe('línea de tiempo con los colores del tema (auditoría de UI, tanda 6)', () => {
  const { StyleSheet } = jest.requireActual('react-native')
  const { themeColors, useThemeStore } = jest.requireActual('@/libs/theme')
  afterEach(() => useThemeStore.setState({ mode: 'system' }))

  it.each(['light', 'dark'] as const)('en %s el riel de cada tramo sale del tema, no de un gris fijo', async (mode) => {
    useThemeStore.setState({ mode })
    pantalla()
    await screen.findByText('Pedido A00419')
    const riel = StyleSheet.flatten(screen.getByTestId('tramo-Preparando').props.style).backgroundColor
    expect(riel).toBe(themeColors[mode].surfaceAlt)
    expect(riel).not.toBe('#33403D')
  })
})

describe('BT-05 · comisión estimada sin permiso de simulación', () => {
  const urlSim = '/api/v1/comisiones/simulacion/ventas/v9'
  const sinPermiso = () => {
    const base = mockGet.getMockImplementation()!
    mockGet.mockImplementation((url: string, ...r: unknown[]) => (
      url === urlSim ? Promise.reject(new ApiError(403, 'No tenés permisos para esta acción.')) : base(url, ...r)
    ))
  }

  it('un 403 oculta la estimación en silencio: sin aviso de error y sin reintentos', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 0 } } })
    sinPermiso()
    render(<QueryClientProvider client={qc}><DetalleVenta id="v9" /></QueryClientProvider>)
    expect(await screen.findByText('Pedido A00419')).toBeTruthy()
    await waitFor(() => expect(mockGet.mock.calls.filter(([u]) => u === urlSim).length).toBeGreaterThanOrEqual(1))
    await new Promise((r) => setTimeout(r, 150))
    // La clave cambia una vez (llegan total y cobrado): como mucho un pedido por clave, ninguno reintentado ni nuevo después del 403.
    const pedidos = mockGet.mock.calls.filter(([u]) => u === urlSim).length
    expect(pedidos).toBeLessThanOrEqual(2)
    await new Promise((r) => setTimeout(r, 150))
    expect(mockGet.mock.calls.filter(([u]) => u === urlSim)).toHaveLength(pedidos)
    expect(screen.queryByText(/Tu comisión estimada/)).toBeNull()
    expect(screen.queryByText(/No tenés permisos/)).toBeNull()
    expect(screen.queryByText(/No se pudo/)).toBeNull()
  })

  it('otros errores siguen como hoy: se reintenta y la estimación queda oculta', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 0 } } })
    const base = mockGet.getMockImplementation()!
    mockGet.mockImplementation((url: string, ...r: unknown[]) => (
      url === urlSim ? Promise.reject(new ApiError(500, 'Error interno del servidor. Intentá más tarde.')) : base(url, ...r)
    ))
    render(<QueryClientProvider client={qc}><DetalleVenta id="v9" /></QueryClientProvider>)
    expect(await screen.findByText('Pedido A00419')).toBeTruthy()
    await waitFor(() => expect(mockGet.mock.calls.filter(([u]) => u === urlSim).length).toBeGreaterThanOrEqual(2))
    expect(screen.queryByText(/Tu comisión estimada/)).toBeNull()
  })
})
