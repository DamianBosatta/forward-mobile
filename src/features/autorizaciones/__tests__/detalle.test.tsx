import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { AVISO_DEUDA_VENCIDA } from '@/features/clientes/components/CreditoDelCliente'
import { DetalleAutorizacion } from '../components/DetalleAutorizacion'

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'http://api.test',
  api: { get: (url: string) => mockGet(url), post: (url: string, body: unknown) => mockPost(url, body) },
}))
const mockBack = jest.fn()
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: mockBack }) }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false, isLarge: false }) }))

const VENTA = {
  venta: {
    id: 'v1', codigoPedido: 'A00428', estado: 9, version: 42, clienteNombre: 'Gral. Paz 10450 - Limpieza Total', vendedorNombre: 'Lucía Ferreyra',
    totalAmount: 336076.11, subtotalBrutoAmount: 331788.96, montoDescuentoAmount: 0, cargoFleteAmount: 4287.15,
    motivoPendienteAutorizacion: 2 | 1, motivoVentaSinStock: 'Entra el martes', gananciaBrutaAmount: null, margenBrutoPorcentaje: null,
  },
  detalles: [{ id: 'd1', productoNombre: 'Detergente Magistral', cantidad: 24, precioUnitario: 2323.2, subtotal: 55756.8, porcentajeDescuentoItem: 12 }],
}
const PREVIEW = {
  ventaId: 'v1', totalSacrificio: 0, valorStockLiberado: 0,
  items: [{ detalleId: 'd1', productoId: 'p1', productoNombre: 'Detergente Magistral', cantidad: 24, precioEfectivo: 2323.2, precioMinimoRentable: 2420, aporteOverhead: null, sacrificio: 96.8 }],
}

/** Como en la web: decidir pide CAP_AUTORIZAR_VENTA y modificar Ventas (canUpdate), no solo leerlo. */
function permisos(...modulos: string[]) {
  useAuthStore.setState({ user: { id: 'u1', username: 'marina', roles: [], permissions: modulos.map((module) => ({ module, canRead: true, canUpdate: module === 'MOD_VENTAS' })) } } as never)
}
function permisosSoloLecturaDeVentas(...modulos: string[]) {
  useAuthStore.setState({ user: { id: 'u1', username: 'marina', roles: [], permissions: modulos.map((module) => ({ module, canRead: true })) } } as never)
}

function pintar(venta: object = VENTA) {
  mockGet.mockImplementation((url: string) => Promise.resolve(url.endsWith('autorizacion-preview') ? PREVIEW : venta))
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
}

const abrirRentabilidad = async () => { await userEvent.press(await screen.findByRole('button', { name: 'Ver la rentabilidad' })) }
/** La cuenta del cliente vive plegada dentro de la tarjeta de resumen (lámina): se abre con "Cuenta del cliente · Ver". */
const verCuenta = async () => {
  await userEvent.press(await screen.findByRole('button', { name: 'Ver la cuenta del cliente' }))
  return screen.findByTestId('bloque-cliente')
}

beforeEach(() => {
  jest.clearAllMocks()
  mockPost.mockResolvedValue(true)
})

describe('Autorizar venta: el detalle', () => {
  it('la tarjeta de arriba lleva la dirección como título y "cliente · vendedor · hace N" (lámina AutorizarVenta)', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    const hace3h = new Date(Date.now() - 3 * 3600_000).toISOString()
    const PENDIENTES = [{ id: 'v1', direccionCliente: 'Gral. Paz 10450', nombreFantasiaCliente: 'Limpieza Total', fechaPendiente: hace3h }]
    mockGet.mockImplementation((url: string) =>
      Promise.resolve(url.endsWith('autorizacion-preview') ? PREVIEW : url.endsWith('pendientes-autorizacion') ? PENDIENTES : VENTA))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)

    expect(await screen.findByText('Gral. Paz 10450')).toBeTruthy()
    expect(screen.getByText(/^Limpieza Total · Lucía Ferreyra · hace/)).toBeTruthy()
  })

  it('sin la fila de la bandeja, el título es el nombre del cliente y no se inventa la dirección', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    pintar()
    expect(await screen.findByText('Gral. Paz 10450 - Limpieza Total')).toBeTruthy()
    expect(screen.getByText('Lucía Ferreyra')).toBeTruthy()
  })

  it('muestra todos los motivos y el del vendedor, las líneas y los totales', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    pintar()
    expect(await screen.findByText('A00428')).toBeTruthy()
    expect(screen.getByText(/margen en amarillo/)).toBeTruthy()
    expect(screen.getByText(/Falta stock/)).toBeTruthy()
    expect(screen.getByText('Motivo del vendedor: «Entra el martes»')).toBeTruthy()
    expect(screen.getByText('24 × $ 2.323,20 · Desc. 12,0 %')).toBeTruthy()
    expect(screen.getByLabelText('Flete: $ 4.287,15')).toBeTruthy()
  })

  describe('detalle de cada motivo (forward-system #907)', () => {
    const CON_DETALLE = {
      ...VENTA,
      venta: { ...VENTA.venta, motivoPendienteAutorizacion: 32 | 4 | 16 },
      detalleMotivos: [
        { motivo: 'DescuentoExcedeTope', texto: 'Detergente Magistral con descuento de 15 % (tope 10 %)', productoNombre: 'Detergente Magistral', porcentajeDescuento: 15, topeDescuento: 10 },
        { motivo: 'DescuentoExcedeTope', texto: 'Lavandina Ayudín con descuento de 20 % (tope 10 %)', productoNombre: 'Lavandina Ayudín', porcentajeDescuento: 20, topeDescuento: 10 },
        { motivo: 'ClienteConDeudaVencida', texto: 'El cliente tiene deuda vencida de más de 30 días ($125.000,00 vencidos)', montoVencido: 125000 },
        { motivo: 'SuperaTopeCredito', texto: 'Supera el tope de crédito del cliente (tope $1.000.000,00; saldo $600.000,00 + comprometido $300.000,00 + esta venta $450.000,00)' },
      ],
    }

    it('con un servidor nuevo muestra el texto de cada motivo, con sus montos y productos', async () => {
      permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
      pintar(CON_DETALLE)
      expect(await screen.findByText('• Detergente Magistral con descuento de 15 % (tope 10 %)')).toBeTruthy()
      expect(screen.getByText('• Lavandina Ayudín con descuento de 20 % (tope 10 %)')).toBeTruthy()
      expect(screen.getByText(/\$125\.000,00 vencidos/)).toBeTruthy()
      expect(screen.getByText(/Supera el tope de crédito del cliente \(tope \$1\.000\.000,00/)).toBeTruthy()
      // Las frases genéricas de las banderas ya no se repiten.
      expect(screen.queryByText('• Supera el tope de descuento del vendedor')).toBeNull()
      expect(screen.queryByText('• Supera el tope de crédito del cliente')).toBeNull()
    })

    it('con un servidor anterior (sin detalleMotivos) se queda con las frases de las banderas', async () => {
      permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
      pintar({ ...CON_DETALLE, detalleMotivos: undefined })
      expect(await screen.findByText('• Supera el tope de descuento del vendedor')).toBeTruthy()
      expect(screen.getByText('• El cliente tiene deuda vencida de más de 30 días')).toBeTruthy()
      expect(screen.getByText('• Supera el tope de crédito del cliente')).toBeTruthy()
    })

    it('con detalleMotivos en null o vacío (quien no puede autorizar) también usa las banderas', async () => {
      permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
      pintar({ ...CON_DETALLE, detalleMotivos: [] })
      expect(await screen.findByText('• Supera el tope de crédito del cliente')).toBeTruthy()
    })

    it('el motivo del vendedor por falta de stock sigue debajo, y la razón obligatoria sigue saliendo de las banderas', async () => {
      permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
      pintar({
        ...VENTA,
        detalleMotivos: [
          { motivo: 'MargenPorDebajoDelMinimo', texto: 'Detergente Magistral: precio $2.323,20, por debajo del mínimo rentable $2.420,00' },
          { motivo: 'StockInsuficiente', texto: 'Sin stock: Saphirus Textil (faltan 24 u.)' },
        ],
      })
      expect(await screen.findByText('• Sin stock: Saphirus Textil (faltan 24 u.)')).toBeTruthy()
      expect(screen.getByText('Motivo del vendedor: «Entra el martes»')).toBeTruthy()
      await userEvent.press(screen.getByRole('button', { name: 'Revisar y autorizar' }))
      const hoja = within(screen.getByLabelText('Autorizar venta'))
      expect(hoja.getByRole('button', { name: 'Autorizar' }).props.accessibilityState.disabled).toBe(true)
    })
  })

  const pidioPreview = () => mockGet.mock.calls.some(([u]) => String(u).includes('autorizacion-preview'))

  it('sin CAP_VER_COSTOS quien autoriza ve precio, mínimo y sacrificio de la línea, pero ningún costo (forward-system #951)', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    pintar()
    await abrirRentabilidad()
    const piso = await screen.findByTestId('bloque-piso')
    // El precio y el mínimo ya están en la tarjeta del producto: el bloque no los repite.
    expect(within(piso).queryByText(/Mínimo/)).toBeNull()
    expect(within(piso).getByText('Sacrificio $ 96,80')).toBeTruthy()
    expect(screen.queryByTestId('bloque-costos')).toBeNull()
    expect(screen.queryByText(/Ganancia bruta|Aporte/)).toBeNull()
  })

  it('sin CAP_AUTORIZAR_VENTA no pide la vista previa aunque tenga Reportes y costos (el servidor daría 403)', async () => {
    permisos('MOD_VENTAS', 'MOD_REPORTES', 'CAP_VER_COSTOS')
    pintar()
    await abrirRentabilidad()
    await screen.findByTestId('bloque-costos')
    expect(pidioPreview()).toBe(false)
    expect(screen.queryByTestId('bloque-piso')).toBeNull()
  })

  it('con CAP_VER_COSTOS, lo que el servidor manda en null se ve "—", nunca "$ 0"', async () => {
    permisos('MOD_VENTAS', 'MOD_REPORTES', 'CAP_AUTORIZAR_VENTA', 'CAP_VER_COSTOS')
    pintar()
    await abrirRentabilidad()
    const piso = await screen.findByTestId('bloque-piso')
    expect(within(piso).getByText('Aporte — · Sacrificio $ 96,80')).toBeTruthy()
    const bloque = screen.getByTestId('bloque-costos')
    expect(within(bloque).getAllByText('—')).toHaveLength(3) // costo, ganancia y margen de la venta
    expect(within(bloque).queryByText(/\$ 0,00/)).toBeNull()
    expect(within(piso).getByText('Margen — · Piso —')).toBeTruthy()
  })

  it('con CAP_VER_COSTOS muestra el costo de la venta y el margen y el piso de cada línea del servidor (cierre del bloque 9)', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA', 'CAP_VER_COSTOS')
    const conMargen = { ...PREVIEW, costoTotal: 48000, items: [{ ...PREVIEW.items[0], margenPorcentaje: 13.9, pisoPorcentaje: 17.36 }] }
    mockGet.mockImplementation((url: string) => Promise.resolve(url.endsWith('autorizacion-preview') ? conMargen : VENTA))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
    await abrirRentabilidad()
    const piso = await screen.findByTestId('bloque-piso')
    expect(within(piso).getByText('Margen 13,9 % · Piso 17,4 %')).toBeTruthy()
    expect(within(screen.getByTestId('bloque-costos')).getByText('$ 48.000,00')).toBeTruthy()
  })

  it('sin CAP_VER_COSTOS no dibuja margen ni piso de la línea aunque lleguen', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    const conMargen = { ...PREVIEW, items: [{ ...PREVIEW.items[0], margenPorcentaje: 13.9, pisoPorcentaje: 17.36 }] }
    mockGet.mockImplementation((url: string) => Promise.resolve(url.endsWith('autorizacion-preview') ? conMargen : VENTA))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
    await abrirRentabilidad()
    await screen.findByTestId('bloque-piso')
    expect(screen.queryByText(/Margen 13,9/)).toBeNull()
  })

  it('con CAP_AUTORIZAR_VENTA y costos pero sin Reportes también pide la vista previa', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA', 'CAP_VER_COSTOS')
    pintar()
    await abrirRentabilidad()
    expect(await screen.findByTestId('bloque-piso')).toBeTruthy()
    expect(pidioPreview()).toBe(true)
  })

  it('con margen en amarillo autorizar exige la razón y la manda con la versión del detalle', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    pintar()
    await userEvent.press(await screen.findByRole('button', { name: 'Revisar y autorizar' }))
    const hoja = within(screen.getByLabelText('Autorizar venta'))
    expect(hoja.getByRole('button', { name: 'Autorizar' }).props.accessibilityState.disabled).toBe(true)

    await userEvent.type(hoja.getByLabelText('Razón para autorizar · obligatoria'), 'Cliente estratégico')
    await userEvent.press(hoja.getByRole('button', { name: 'Autorizar' }))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/v1/autorizar', { ventaId: 'v1', version: 42, razon: 'Cliente estratégico', claveIdempotencia: expect.any(String) })
    expect(mockBack).toHaveBeenCalled()
  })

  describe('editar las líneas al autorizar (solo bajar o quitar)', () => {
    const DOS_LINEAS = {
      venta: { ...VENTA.venta, motivoPendienteAutorizacion: 1 },
      detalles: [
        { id: 'd1', productoNombre: 'Detergente Magistral', cantidad: 10, precioUnitario: 100, subtotal: 1000, porcentajeDescuentoItem: 0 },
        { id: 'd2', productoNombre: 'Lavandina Ayudín', cantidad: 4, precioUnitario: 50, subtotal: 200, porcentajeDescuentoItem: 0 },
      ],
    }
    async function abrirConCantidades(cantidades: Record<string, string>) {
      permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
      pintar(DOS_LINEAS)
      await screen.findByText('Líneas (2)')
      // Las cantidades se ajustan en la hoja "Revisar y autorizar", no en el detalle (lámina, sección 3).
      expect(screen.queryByLabelText('Cantidad de Detergente Magistral')).toBeNull()
      await userEvent.press(screen.getByRole('button', { name: 'Autorizar' }))
      const hoja = within(screen.getByLabelText('Autorizar venta'))
      for (const [nombre, texto] of Object.entries(cantidades)) {
        await userEvent.clear(hoja.getByLabelText(`Cantidad de ${nombre}`))
        await userEvent.type(hoja.getByLabelText(`Cantidad de ${nombre}`), texto)
      }
      return hoja
    }

    it('bajar una cantidad manda el ajuste y muestra "10 → 9" antes de confirmar', async () => {
      const hoja = await abrirConCantidades({ 'Detergente Magistral': '9' })
      expect(hoja.getByText('10 → 9')).toBeTruthy()
      await userEvent.press(hoja.getByRole('button', { name: 'Autorizar con cambios' }))
      expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/v1/autorizar', {
        ventaId: 'v1', version: 42, razon: null, ajustes: [{ ventaDetalleId: 'd1', cantidadNueva: 9 }], claveIdempotencia: expect.any(String)
      })
    })

    it('quitar una línea (cantidad 0) manda cantidadNueva 0 y muestra "quitado"', async () => {
      const hoja = await abrirConCantidades({ 'Lavandina Ayudín': '0' })
      expect(hoja.getByText('quitado')).toBeTruthy()
      await userEvent.press(hoja.getByRole('button', { name: 'Autorizar con cambios' }))
      expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/v1/autorizar', {
        ventaId: 'v1', version: 42, razon: null, ajustes: [{ ventaDetalleId: 'd2', cantidadNueva: 0 }], claveIdempotencia: expect.any(String)
      })
    })

    describe('el total en pantalla mientras se edita', () => {
      const CON_DESCUENTO_Y_FLETE = {
        venta: { ...VENTA.venta, motivoPendienteAutorizacion: 1, subtotalBrutoAmount: 1200, porcentajeDescuento: 10, montoDescuentoAmount: 120, cargoFleteAmount: 30, totalAmount: 1110 },
        detalles: DOS_LINEAS.detalles,
      }
      async function escribirEnLaHoja(cantidades: Record<string, string>) {
        await userEvent.press(screen.getByRole('button', { name: 'Autorizar' }))
        const hoja = within(screen.getByLabelText('Autorizar venta'))
        for (const [nombre, texto] of Object.entries(cantidades)) {
          await userEvent.clear(hoja.getByLabelText(`Cantidad de ${nombre}`))
          await userEvent.type(hoja.getByLabelText(`Cantidad de ${nombre}`), texto)
        }
      }
      async function editar(cantidades: Record<string, string>) {
        permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
        pintar(CON_DESCUENTO_Y_FLETE)
        await screen.findByText('Líneas (2)')
        await escribirEnLaHoja(cantidades)
      }

      it('sin editar muestra el total del servidor', async () => {
        await editar({})
        expect(screen.getAllByLabelText('Total: $ 1.110,00').length).toBe(2)
        expect(screen.queryByLabelText(/Total estimado/)).toBeNull()
      })

      it('bajar 10 → 9 recalcula subtotal de la línea, subtotal, descuento y total, y lo rotula estimado', async () => {
        await editar({ 'Detergente Magistral': '9' })
        expect(screen.getAllByLabelText('Total estimado: $ 1.020,00').length).toBe(2)
        expect(screen.queryByLabelText('Total: $ 1.110,00')).toBeNull()
        expect(screen.getByLabelText('Subtotal: $ 1.100,00')).toBeTruthy()
        expect(screen.getByLabelText('Descuento general: -$ 110,00')).toBeTruthy()
        expect(screen.getByLabelText('Flete: $ 30,00')).toBeTruthy()
        expect(screen.getByText('$ 900,00')).toBeTruthy()
      })

      it('venta con factura del régimen nuevo (IVA > 0): el total que se estima es del neto y lo dice "sin IVA"', async () => {
        permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
        pintar({ ...CON_DESCUENTO_Y_FLETE, venta: { ...CON_DESCUENTO_Y_FLETE.venta, totalNetoAmount: 1110, ivaAmount: 233.1, totalAmount: 1343.1 } })
        await screen.findByText('Líneas (2)')
        await escribirEnLaHoja({ 'Detergente Magistral': '9' })
        expect(screen.getAllByLabelText('Total estimado sin IVA: $ 1.020,00').length).toBe(2)
        expect(screen.queryByLabelText(/^Total estimado: /)).toBeNull()
      })

      it('quitar una línea (0) la descuenta del total', async () => {
        await editar({ 'Lavandina Ayudín': '0' })
        expect(screen.getAllByLabelText('Total estimado: $ 930,00').length).toBe(2)
        expect(screen.getByLabelText('Subtotal: $ 1.000,00')).toBeTruthy()
      })

      it('con descuento por línea el unitario del servidor ya es neto: subtotal = neto × cantidad, sin descontar dos veces', async () => {
        // 100 con 10 % de descuento: el servidor manda precioUnitario 90 y subtotal 900 (10 × 90).
        const CON_DESCUENTO_DE_LINEA = {
          venta: { ...CON_DESCUENTO_Y_FLETE.venta, subtotalBrutoAmount: 1080, porcentajeDescuento: 10, montoDescuentoAmount: 108, cargoFleteAmount: 30, totalAmount: 1002 },
          detalles: [
            { id: 'd1', productoNombre: 'Detergente Magistral', cantidad: 10, precioUnitario: 90, subtotal: 900, porcentajeDescuentoItem: 10 },
            { id: 'd2', productoNombre: 'Lavandina Ayudín', cantidad: 4, precioUnitario: 45, subtotal: 180, porcentajeDescuentoItem: 10 },
          ],
        }
        permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
        pintar(CON_DESCUENTO_DE_LINEA)
        await screen.findByText('Líneas (2)')
        await escribirEnLaHoja({ 'Detergente Magistral': '9' })
        // 9 × 90 = 810; subtotal 810 + 180 = 990; descuento 99; total 990 - 99 + 30 = 921.
        expect(screen.getByText('$ 810,00')).toBeTruthy()
        expect(screen.getByLabelText('Subtotal: $ 990,00')).toBeTruthy()
        expect(screen.getByLabelText('Descuento general: -$ 99,00')).toBeTruthy()
        expect(screen.getAllByLabelText('Total estimado: $ 921,00').length).toBe(2)
      })

      it('con una cantidad inválida no muestra un total que parezca definitivo', async () => {
        await editar({ 'Detergente Magistral': '11' })
        expect(screen.queryByLabelText('Total: $ 1.110,00')).toBeNull()
        expect(screen.getAllByLabelText('Total estimado: —').length).toBe(2)
      })
    })

    it('sin tocar las líneas no manda ajustes (igual que hoy)', async () => {
      const hoja = await abrirConCantidades({})
      await userEvent.press(hoja.getByRole('button', { name: 'Autorizar' }))
      expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/v1/autorizar', { ventaId: 'v1', version: 42, razon: null, claveIdempotencia: expect.any(String) })
    })

    it('quitar todas las líneas no deja autorizar y manda a rechazar', async () => {
      const hoja = await abrirConCantidades({ 'Detergente Magistral': '0', 'Lavandina Ayudín': '0' })
      expect(hoja.getByText(/rechazá la venta/i)).toBeTruthy()
      expect(hoja.getByRole('button', { name: 'Autorizar con cambios' }).props.accessibilityState.disabled).toBe(true)
      await userEvent.press(hoja.getByRole('button', { name: 'Autorizar con cambios' }))
      expect(mockPost).not.toHaveBeenCalled()
    })

    it('una cantidad que no baja no deja autorizar y lo dice en la línea', async () => {
      const hoja = await abrirConCantidades({ 'Detergente Magistral': '12' })
      expect(hoja.getByText(/Solo se puede bajar/)).toBeTruthy()
      expect(hoja.getByRole('button', { name: 'Autorizar' }).props.accessibilityState.disabled).toBe(true)
      await userEvent.press(hoja.getByRole('button', { name: 'Autorizar' }))
      expect(mockPost).not.toHaveBeenCalled()
    })
  })

  it('tras rechazar no vuelve a pedir la vista previa de esa venta (el servidor daría 400 y se vería el error)', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    pintar()
    const pedidosDeVistaPrevia = () => mockGet.mock.calls.filter(([u]) => String(u).endsWith('autorizacion-preview')).length
    await userEvent.press(await screen.findByRole('button', { name: 'Rechazar' }))
    await waitFor(() => expect(pedidosDeVistaPrevia()).toBe(1))
    const hoja = within(screen.getByLabelText('Rechazar venta'))
    await userEvent.type(hoja.getByLabelText('Motivo del rechazo · obligatorio'), 'Precio fuera de lista')
    await userEvent.press(hoja.getByRole('button', { name: 'Rechazar' }))
    await waitFor(() => expect(mockBack).toHaveBeenCalled())
    // La venta pasó a otro estado: la invalidación del detalle no tiene que arrastrar la vista previa.
    await new Promise((r) => setTimeout(r, 50))
    expect(pedidosDeVistaPrevia()).toBe(1)
  })

  describe('descuento adicional al autorizar (opcional)', () => {
    const SIN_AMARILLO = { ...VENTA, venta: { ...VENTA.venta, motivoPendienteAutorizacion: 1 } }
    async function abrirHoja() {
      permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
      pintar(SIN_AMARILLO)
      await userEvent.press(await screen.findByRole('button', { name: 'Autorizar' }))
      const hoja = within(screen.getByLabelText('Autorizar venta'))
      await waitFor(() => expect(hoja.getByRole('button', { name: 'Autorizar' }).props.accessibilityState.disabled).toBeFalsy())
      return hoja
    }

    it('se manda en el pedido de autorizar, con coma o punto decimal', async () => {
      const hoja = await abrirHoja()
      expect(hoja.getByText(/No cambia la comisión del vendedor/)).toBeTruthy()
      await userEvent.type(hoja.getByLabelText('Descuento adicional al autorizar (opcional)'), '5,25')
      await userEvent.press(hoja.getByRole('button', { name: 'Autorizar' }))
      expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/v1/autorizar', { ventaId: 'v1', version: 42, razon: null, descuentoAdicionalPorcentaje: 5.25, claveIdempotencia: expect.any(String) })
    })

    it.each([['12,345', 'hasta 2 decimales'], ['150', 'entre 0 y 100'], ['abc', 'Escribí un número']])(
      '"%s" no se manda: avisa (%s) y no deja autorizar',
      async (texto, aviso) => {
        const hoja = await abrirHoja()
        await userEvent.type(hoja.getByLabelText('Descuento adicional al autorizar (opcional)'), texto)
        expect(hoja.getByLabelText('Descuento adicional al autorizar (opcional)').props.accessibilityHint).toMatch(aviso)
        expect(hoja.getByRole('button', { name: 'Autorizar' }).props.accessibilityState.disabled).toBe(true)
        await userEvent.press(hoja.getByRole('button', { name: 'Autorizar' }))
        expect(mockPost).not.toHaveBeenCalled()
      },
    )

    it('con descuento, la razón avisa que el piso la puede volver obligatoria', async () => {
      const hoja = await abrirHoja()
      const aviso = 'Si el descuento deja líneas por debajo del piso, la razón es obligatoria.'
      expect(hoja.queryByText(aviso)).toBeNull()
      await userEvent.type(hoja.getByLabelText('Descuento adicional al autorizar (opcional)'), '5')
      expect(hoja.getByText(aviso)).toBeTruthy()
      expect(hoja.getByLabelText('Razón para autorizar (opcional)').props.accessibilityHint).toBe(aviso)
    })

    it('vacío o en 0 no se manda el campo (sin descuento adicional)', async () => {
      const hoja = await abrirHoja()
      await userEvent.type(hoja.getByLabelText('Descuento adicional al autorizar (opcional)'), '0')
      await userEvent.press(hoja.getByRole('button', { name: 'Autorizar' }))
      expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/v1/autorizar', { ventaId: 'v1', version: 42, razon: null, claveIdempotencia: expect.any(String) })
    })
  })

  it('si la venta ya no espera autorización, no ofrece decidir', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    pintar({ ...VENTA, venta: { ...VENTA.venta, estado: 2 } })
    expect(await screen.findByText('Esta venta ya no espera autorización.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Revisar y autorizar' })).toBeNull()
  })

  it('sin CAP_AUTORIZAR_VENTA (entrando por un enlace) el detalle es de solo lectura', async () => {
    permisos('MOD_VENTAS')
    pintar()
    expect(await screen.findByText(/necesitás el permiso de autorizar ventas/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Revisar y autorizar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull()
  })

  it('con CAP_AUTORIZAR_VENTA pero Ventas solo en lectura no decide (igual que la web: capacidad + modificar Ventas)', async () => {
    permisosSoloLecturaDeVentas('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    pintar()
    expect(await screen.findByText(/Por qué espera/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Revisar y autorizar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull()
    expect(screen.getByText(/permiso de modificar ventas/)).toBeTruthy()
  })

  it('"Ver cuenta corriente del cliente" lleva a la cuenta del cliente, solo con Cuentas corrientes', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA', 'MOD_CC')
    pintar({ ...VENTA, venta: { ...VENTA.venta, clienteId: 'c9' } })
    await userEvent.press(await screen.findByRole('button', { name: 'Ver la cuenta del cliente' }))
    await userEvent.press(await screen.findByRole('link', { name: 'Ver cuenta corriente del cliente' }))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/cuentas/[id]', params: { id: 'c9' } })
  })

  it('sin Cuentas corrientes no ofrece el enlace a la cuenta', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    pintar({ ...VENTA, venta: { ...VENTA.venta, clienteId: 'c9' } })
    await screen.findByText(/Por qué espera/)
    expect(screen.queryByRole('button', { name: 'Ver la cuenta del cliente' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Ver cuenta corriente del cliente' })).toBeNull()
  })

  it('al abrir la decisión vuelve a pedir la venta y manda la versión nueva, no la cacheada', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    let pedidos = 0
    mockGet.mockImplementation((url: string) =>
      Promise.resolve(url.endsWith('autorizacion-preview') ? PREVIEW : url.endsWith('pendientes-autorizacion') ? [] : { ...VENTA, venta: { ...VENTA.venta, version: 42 + pedidos++ } }))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
    await userEvent.press(await screen.findByRole('button', { name: 'Revisar y autorizar' }))
    const hoja = within(screen.getByLabelText('Autorizar venta'))
    await userEvent.type(hoja.getByLabelText('Razón para autorizar · obligatoria'), 'ok')
    await waitFor(() => expect(hoja.getByRole('button', { name: 'Autorizar' }).props.accessibilityState.disabled).toBeFalsy())
    await userEvent.press(hoja.getByRole('button', { name: 'Autorizar' }))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Ventas/v1/autorizar', { ventaId: 'v1', version: 43, razon: 'ok', claveIdempotencia: expect.any(String) })
  })

  it('tras un 409 vuelve a pedir la venta y el reintento manda la versión nueva', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    let version = 42
    mockGet.mockImplementation((url: string) =>
      Promise.resolve(url.endsWith('autorizacion-preview') ? PREVIEW : { ...VENTA, venta: { ...VENTA.venta, version } }))
    mockPost.mockRejectedValueOnce(Object.assign(new Error('Conflicto: el dato fue modificado por otro usuario.'), { status: 409 }))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
    await userEvent.press(await screen.findByRole('button', { name: 'Revisar y autorizar' }))
    const hoja = within(screen.getByLabelText('Autorizar venta'))
    await userEvent.type(hoja.getByLabelText('Razón para autorizar · obligatoria'), 'ok')
    await waitFor(() => expect(hoja.getByRole('button', { name: 'Autorizar' }).props.accessibilityState.disabled).toBeFalsy())
    version = 44 // otro usuario editó la venta
    await userEvent.press(hoja.getByRole('button', { name: 'Autorizar' }))
    // Un 409 real del servidor cierra la hoja y avisa en el detalle, igual que la guarda local.
    expect(await screen.findByText(/Otra persona modificó o resolvió esta venta/)).toBeTruthy()
    expect(screen.queryByLabelText('Autorizar venta')).toBeNull()

    await waitFor(() => expect(mockGet.mock.calls.filter(([u]) => u === '/api/v1/Ventas/v1').length).toBeGreaterThanOrEqual(3))
    await userEvent.press(await screen.findByRole('button', { name: 'Revisar y autorizar' }))
    const hoja2 = within(screen.getByLabelText('Autorizar venta'))
    await userEvent.type(hoja2.getByLabelText('Razón para autorizar · obligatoria'), 'ok')
    await waitFor(() => expect(hoja2.getByRole('button', { name: 'Autorizar' }).props.accessibilityState.disabled).toBeFalsy())
    await userEvent.press(hoja2.getByRole('button', { name: 'Autorizar' }))
    expect(mockPost).toHaveBeenLastCalledWith('/api/v1/Ventas/v1/autorizar', { ventaId: 'v1', version: 44, razon: 'ok', claveIdempotencia: expect.any(String) })
  })

  describe('el cliente: condición de pago, saldo y vencido (de la ficha del cliente)', () => {
    const CON_CLIENTE = { ...VENTA, venta: { ...VENTA.venta, clienteId: 'c1' } }
    const FICHA = '/api/v1/socios-comerciales/c1'
    const SOCIO = {
      id: 'c1', razonSocial: 'Limpieza Total SRL', puedeVerSaldo: true, saldoAmount: 450000,
      condicionPago: { tipo: 'DiasDesdeEntrega', dias: 30 },
      deudaVencidaAmount: 120000, deudaVencidaTstAmount: 0, deudaVencidaNormalAmount: 120000, creditoDisponible: -50000,
    }
    const pedidos = (url: string) => mockGet.mock.calls.filter(([u]) => String(u).includes(url))

    function pintarConCliente(ficha: () => Promise<unknown>, ...modulos: string[]) {
      permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA', ...(modulos.length ? modulos : ['MOD_CLIENTES']))
      mockGet.mockImplementation((url: string) => {
        if (url.endsWith('autorizacion-preview')) return Promise.resolve(PREVIEW)
        if (url.includes('socios-comerciales')) return ficha()
        return Promise.resolve(CON_CLIENTE)
      })
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      return render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
    }
    const botonesUsables = async () => {
      for (const name of ['Revisar y autorizar', 'Rechazar']) {
        const boton = await screen.findByRole('button', { name })
        expect(boton.props.accessibilityState?.disabled).toBeFalsy()
      }
    }

    it('muestra condición de pago, saldo, vencido y disponible del servidor, sin el aviso de pedidos nuevos', async () => {
      pintarConCliente(() => Promise.resolve(SOCIO))
      const bloque = await verCuenta()
      expect(within(bloque).getByLabelText('Condición de pago: Cuenta corriente, 30 días desde la entrega')).toBeTruthy()
      expect(within(bloque).getByLabelText('Saldo: $ 450.000,00')).toBeTruthy()
      expect(within(bloque).getByLabelText('Vencido (más de 30 días): $ 120.000,00 · Normal')).toBeTruthy()
      expect(within(bloque).getByLabelText('Disponible: Pasado del tope por $ 50.000,00')).toBeTruthy()
      // La venta ya está por autorizar: el aviso "los pedidos nuevos van a quedar por autorizar" no corresponde.
      expect(within(bloque).queryByText(AVISO_DEUDA_VENCIDA)).toBeNull()
      expect(pedidos(FICHA)).toHaveLength(1)
      await botonesUsables()
    })

    it('sin deuda vencida y con tope, muestra el disponible y no inventa un vencido', async () => {
      pintarConCliente(() => Promise.resolve({ ...SOCIO, deudaVencidaAmount: 0, creditoDisponible: 80000 }))
      const bloque = await verCuenta()
      expect(within(bloque).getByLabelText('Disponible: $ 80.000,00')).toBeTruthy()
      expect(within(bloque).queryByText(/Vencido/)).toBeNull()
    })

    it('si el servidor redacta los importes (puedeVerSaldo false) solo queda la condición de pago, nunca "$ 0"', async () => {
      pintarConCliente(() => Promise.resolve({
        ...SOCIO, puedeVerSaldo: false, saldoAmount: 0, deudaVencidaAmount: 0, deudaVencidaNormalAmount: 0, creditoDisponible: 0,
      }))
      const bloque = await verCuenta()
      expect(within(bloque).getByLabelText('Condición de pago: Cuenta corriente, 30 días desde la entrega')).toBeTruthy()
      expect(within(bloque).queryByText(/Saldo|Vencido|Disponible/)).toBeNull()
      expect(within(bloque).queryByText(/\$ /)).toBeNull()
    })

    it('con un servidor anterior (sin vencido ni disponible) muestra lo que hay y no falla', async () => {
      const { deudaVencidaAmount, deudaVencidaTstAmount, deudaVencidaNormalAmount, creditoDisponible, ...anterior } = SOCIO
      void [deudaVencidaAmount, deudaVencidaTstAmount, deudaVencidaNormalAmount, creditoDisponible]
      pintarConCliente(() => Promise.resolve(anterior))
      const bloque = await verCuenta()
      expect(within(bloque).getByLabelText('Saldo: $ 450.000,00')).toBeTruthy()
      expect(within(bloque).queryByText(/Vencido|Disponible/)).toBeNull()
    })

    it('sin tope (disponible null) ni condición cargada: no hay Disponible y la condición es Contado', async () => {
      pintarConCliente(() => Promise.resolve({ ...SOCIO, creditoDisponible: null, deudaVencidaAmount: 0, condicionPago: null }))
      const bloque = await verCuenta()
      expect(within(bloque).getByLabelText('Condición de pago: Contado')).toBeTruthy()
      expect(within(bloque).queryByText(/Disponible/)).toBeNull()
    })

    it('si el servidor ni manda puedeVerSaldo (muy anterior), no muestra importes que podrían estar redactados', async () => {
      const { puedeVerSaldo, ...sinFlag } = SOCIO
      void puedeVerSaldo
      pintarConCliente(() => Promise.resolve(sinFlag))
      const bloque = await verCuenta()
      expect(within(bloque).queryByText(/Saldo|Vencido|Disponible/)).toBeNull()
    })

    it.each([[403, 'No tenés permisos para esta acción.'], [404, 'No encontrado']])(
      'si la ficha da %s no muestra nada y el resto del detalle y los botones siguen',
      async (status, mensaje) => {
        pintarConCliente(() => Promise.reject(Object.assign(new Error(mensaje), { status })))
        await waitFor(() => expect(pedidos(FICHA)).toHaveLength(1))
        expect(await screen.findByText('A00428')).toBeTruthy()
        expect(screen.getByText(/Falta stock/)).toBeTruthy()
        await botonesUsables()
        await waitFor(() => expect(screen.queryByTestId('bloque-cliente') === null).toBe(true))
        expect(screen.queryByText(mensaje)).toBeNull()
      },
    )

    it('mientras la ficha carga no hay bloque y los botones se pueden usar; al llegar aparece sin tocarlos', async () => {
      let llega: (socio: object) => void = () => {}
      pintarConCliente(() => new Promise((resolver) => { llega = resolver }))
      await botonesUsables()
      expect(screen.queryByTestId('bloque-cliente')).toBeNull()
      await userEvent.press(screen.getByRole('button', { name: 'Rechazar' }))
      expect(screen.getByLabelText('Rechazar venta')).toBeTruthy()

      llega(SOCIO)
      expect(await verCuenta()).toBeTruthy()
      expect(screen.getByLabelText('Rechazar venta')).toBeTruthy()
    })

    it('sin Clientes:Read no pide la ficha (el servidor daría 403) y el detalle queda igual', async () => {
      pintarConCliente(() => Promise.resolve(SOCIO), 'MOD_REPORTES')
      await botonesUsables()
      expect(pedidos('socios-comerciales')).toHaveLength(0)
      expect(screen.queryByTestId('bloque-cliente')).toBeNull()
    })

    it('si la venta no trae clienteId no pide ninguna ficha', async () => {
      permisos('MOD_VENTAS', 'MOD_CLIENTES', 'CAP_AUTORIZAR_VENTA')
      pintar()
      await botonesUsables()
      expect(pedidos('socios-comerciales')).toHaveLength(0)
      expect(screen.queryByTestId('bloque-cliente')).toBeNull()
    })
  })

  it('tras un 409, si la venta ya no espera autorización, no quedan los botones de decidir', async () => {
    permisos('MOD_VENTAS', 'CAP_AUTORIZAR_VENTA')
    let estado = 9
    mockGet.mockImplementation((url: string) =>
      Promise.resolve(url.endsWith('autorizacion-preview') ? PREVIEW : { ...VENTA, venta: { ...VENTA.venta, estado } }))
    mockPost.mockRejectedValueOnce(Object.assign(new Error('Conflicto'), { status: 409 }))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><DetalleAutorizacion id="v1" /></QueryClientProvider>)
    await userEvent.press(await screen.findByRole('button', { name: 'Revisar y autorizar' }))
    const hoja = within(screen.getByLabelText('Autorizar venta'))
    await userEvent.type(hoja.getByLabelText('Razón para autorizar · obligatoria'), 'ok')
    await waitFor(() => expect(hoja.getByRole('button', { name: 'Autorizar' }).props.accessibilityState.disabled).toBeFalsy())
    estado = 2 // otro usuario la resolvió
    await userEvent.press(hoja.getByRole('button', { name: 'Autorizar' }))

    expect(await screen.findByText('Esta venta ya no espera autorización.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Revisar y autorizar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull()
  })
})
